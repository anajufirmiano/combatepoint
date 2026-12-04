from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.core.config import settings
from app.models import PasswordResetCode
from tests.conftest import auth, register

FORGOT = "/api/v1/auth/password/forgot"
RESET = "/api/v1/auth/password/reset"


@pytest.fixture
def debug_codes(monkeypatch):
    monkeypatch.setattr(settings, "password_reset_debug", True)
    monkeypatch.setattr(settings, "password_reset_resend_seconds", 0)


async def _code(client, email: str) -> str:
    r = await client.post(FORGOT, json={"email": email})
    assert r.status_code == 202, r.text
    return r.json()["debug_code"]


async def test_register_saves_full_name_and_requires_it(client):
    tokens = await register(client, "nome@example.com", "athlete")
    assert tokens["user"]["full_name"] == "Pessoa Teste"
    r = await client.post(
        "/api/v1/auth/register",
        json={"email": "semnome@example.com", "password": "senha-forte-123", "role": "athlete"},
    )
    assert r.status_code == 422
    r = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "  Ana   Júlia  ",
            "email": "espaco@example.com",
            "password": "senha-forte-123",
            "accept_terms": True,
            "role": "athlete",
            "birth_date": "1990-01-01",
            "sex": "female",
            "modality": {"modality_id": 1, "rank_id": 1},
        },
    )
    assert r.status_code == 201
    assert r.json()["user"]["full_name"] == "Ana Júlia"


async def test_forgot_answers_the_same_for_unknown_email(client, debug_codes):
    r = await client.post(FORGOT, json={"email": "ninguem@example.com"})
    assert r.status_code == 202
    assert r.json()["debug_code"] is None
    assert "Se o e-mail estiver cadastrado" in r.json()["detail"]


async def test_debug_code_is_hidden_by_default(client, monkeypatch):
    # O padrão do Settings é False; fixa aqui para o teste não depender do .env do container
    monkeypatch.setattr(settings, "password_reset_debug", False)
    await register(client, "prod@example.com", "athlete")
    r = await client.post(FORGOT, json={"email": "prod@example.com"})
    assert r.status_code == 202 and r.json()["debug_code"] is None


async def test_reset_flow_changes_password_and_revokes_sessions(client, debug_codes):
    tokens = await register(client, "Reset@example.com", "athlete")
    code = await _code(client, "reset@example.com")
    assert len(code) == 6 and code.isdigit()

    r = await client.post(
        RESET, json={"email": "reset@example.com", "code": code, "new_password": "nova-senha-456"}
    )
    assert r.status_code == 200, r.text
    assert (await client.get("/api/v1/me", headers=auth(r.json()))).status_code == 200

    # sessão antiga caiu, senha antiga não entra, nova entra
    old = await client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert old.status_code == 401
    login = "/api/v1/auth/login"
    bad = {"email": "reset@example.com", "password": "senha-forte-123"}
    good = {"email": "reset@example.com", "password": "nova-senha-456"}
    assert (await client.post(login, json=bad)).status_code == 401
    assert (await client.post(login, json=good)).status_code == 200

    # código é de uso único
    r = await client.post(
        RESET, json={"email": "reset@example.com", "code": code, "new_password": "outra-senha-789"}
    )
    assert r.status_code == 400


async def test_new_code_invalidates_previous(client, debug_codes):
    await register(client, "dois@example.com", "gym")
    first = await _code(client, "dois@example.com")
    second = await _code(client, "dois@example.com")
    body = {"email": "dois@example.com", "new_password": "nova-senha-456"}
    if first != second:
        assert (await client.post(RESET, json={**body, "code": first})).status_code == 400
    assert (await client.post(RESET, json={**body, "code": second})).status_code == 200


async def test_wrong_code_attempts_are_limited(client, debug_codes):
    await register(client, "tenta@example.com", "athlete")
    code = await _code(client, "tenta@example.com")
    wrong = "000000" if code != "000000" else "111111"
    body = {"email": "tenta@example.com", "new_password": "nova-senha-456"}
    for _ in range(settings.password_reset_max_attempts):
        assert (await client.post(RESET, json={**body, "code": wrong})).status_code == 400
    # depois do limite, nem o código certo vale
    assert (await client.post(RESET, json={**body, "code": code})).status_code == 400


async def test_expired_code_is_rejected(client, db, debug_codes):
    await register(client, "velho@example.com", "athlete")
    code = await _code(client, "velho@example.com")
    await db.execute(
        update(PasswordResetCode).values(expires_at=datetime.now(UTC) - timedelta(minutes=1))
    )
    await db.commit()
    r = await client.post(
        RESET, json={"email": "velho@example.com", "code": code, "new_password": "nova-senha-456"}
    )
    assert r.status_code == 400


async def test_resend_is_throttled_and_code_is_not_stored_in_clear(client, db, monkeypatch):
    monkeypatch.setattr(settings, "password_reset_debug", True)
    await register(client, "spam@example.com", "athlete")
    code = (await client.post(FORGOT, json={"email": "spam@example.com"})).json()["debug_code"]
    again = (await client.post(FORGOT, json={"email": "spam@example.com"})).json()
    assert again["debug_code"] is None  # dentro de 1 minuto não gera outro
    rows = (await db.scalars(select(PasswordResetCode))).all()
    assert len(rows) == 1 and code not in rows[0].code_hash


async def test_reset_validates_payload(client):
    r = await client.post(
        RESET, json={"email": "a@example.com", "code": "12ab", "new_password": "nova-senha-456"}
    )
    assert r.status_code == 422
    r = await client.post(
        RESET, json={"email": "a@example.com", "code": "123456", "new_password": "curta"}
    )
    assert r.status_code == 422
