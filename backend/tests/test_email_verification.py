import logging
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, update

from app.core.config import settings
from app.models import EmailVerificationCode, User
from tests.conftest import auth

REGISTER = "/api/v1/auth/register"
LOGIN = "/api/v1/auth/login"
VERIFY = "/api/v1/auth/verify-email"
RESEND = "/api/v1/auth/resend-verification"
CHANGE = "/api/v1/auth/change-email"
PASSWORD = "senha-forte-123"


def athlete_body(email: str) -> dict:
    return {
        "email": email,
        "password": PASSWORD,
        "role": "athlete",
        "accept_terms": True,
        "full_name": "Pessoa Teste",
        "birth_date": "1995-05-20",
        "sex": "female",
        "modality": {"modality_id": 1, "rank_id": 1},
    }


async def signup(client, email: str = "nova@example.com") -> dict:
    r = await client.post(REGISTER, json=athlete_body(email))
    assert r.status_code == 201, r.text
    return r.json()


@pytest.fixture
def no_cooldown(monkeypatch):
    monkeypatch.setattr(settings, "email_verification_resend_seconds", 0)


async def test_register_sends_code_and_gives_no_session(client, db):
    body = await signup(client)
    assert body["verification_required"] is True
    assert body["resend_in_seconds"] == 60
    assert "access_token" not in body and "refresh_token" not in body
    code = body["debug_code"]
    assert len(code) == 6 and code.isdigit()

    user = await db.scalar(select(User).where(User.email == "nova@example.com"))
    assert user.email_verified is False
    stored = await db.scalar(
        select(EmailVerificationCode).where(EmailVerificationCode.user_id == user.id)
    )
    # o banco guarda só o HMAC, e o código vale 15 minutos
    assert stored.code_hash != code and len(stored.code_hash) == 64
    ttl = stored.expires_at - stored.created_at
    assert timedelta(minutes=14) < ttl <= timedelta(minutes=15, seconds=1)


async def test_login_before_verifying_points_to_code_screen(client):
    await signup(client)
    r = await client.post(LOGIN, json={"email": "nova@example.com", "password": PASSWORD})
    assert r.status_code == 403
    assert r.headers["X-Error-Code"] == "email_not_verified"
    assert "Confirme seu e-mail" in r.json()["detail"]
    # senha errada continua 401 (não revela o estado da conta)
    r = await client.post(LOGIN, json={"email": "nova@example.com", "password": "errada-123"})
    assert r.status_code == 401
    assert "X-Error-Code" not in r.headers


async def test_verify_email_releases_session_and_login(client, db):
    body = await signup(client, "Maiuscula@Example.com")
    r = await client.post(VERIFY, json={"email": "maiuscula@example.com", "code": "000000"})
    if body["debug_code"] == "000000":  # coincidência de 1 em 1 milhão
        return
    assert r.status_code == 400

    r = await client.post(
        VERIFY, json={"email": "maiuscula@example.com", "code": body["debug_code"]}
    )
    assert r.status_code == 200, r.text
    session = r.json()
    assert session["user"]["email"].lower() == "maiuscula@example.com"
    assert (await client.get("/api/v1/me", headers=auth(session))).status_code == 200

    login = await client.post(LOGIN, json={"email": "maiuscula@example.com", "password": PASSWORD})
    assert login.status_code == 200
    # o código não serve de novo
    again = await client.post(
        VERIFY, json={"email": "maiuscula@example.com", "code": body["debug_code"]}
    )
    assert again.status_code == 400


async def test_code_expires(client, db):
    body = await signup(client)
    await db.execute(
        update(EmailVerificationCode).values(expires_at=datetime.now(UTC) - timedelta(seconds=1))
    )
    await db.commit()
    r = await client.post(VERIFY, json={"email": "nova@example.com", "code": body["debug_code"]})
    assert r.status_code == 400
    assert "expirado" in r.json()["detail"]


async def test_too_many_wrong_attempts_burn_the_code(client):
    body = await signup(client)
    wrong = "111111" if body["debug_code"] != "111111" else "222222"
    for _ in range(settings.email_verification_max_attempts):
        r = await client.post(VERIFY, json={"email": "nova@example.com", "code": wrong})
        assert r.status_code == 400
    r = await client.post(VERIFY, json={"email": "nova@example.com", "code": body["debug_code"]})
    assert r.status_code == 400


async def test_resend_has_60s_cooldown_and_replaces_code(client, db):
    first = await signup(client)
    r = await client.post(RESEND, json={"email": "nova@example.com"})
    assert r.status_code == 429
    assert 0 < int(r.headers["Retry-After"]) <= 60
    assert "Aguarde" in r.json()["detail"]

    # passa 1 minuto
    await db.execute(
        update(EmailVerificationCode).values(
            created_at=EmailVerificationCode.created_at - timedelta(seconds=61)
        )
    )
    await db.commit()
    r = await client.post(RESEND, json={"email": "nova@example.com"})
    assert r.status_code == 202, r.text
    second = r.json()["debug_code"]
    assert r.json()["resend_in_seconds"] == 60
    if second != first["debug_code"]:
        old = await client.post(
            VERIFY, json={"email": "nova@example.com", "code": first["debug_code"]}
        )
        assert old.status_code == 400  # o código antigo foi invalidado
    r = await client.post(VERIFY, json={"email": "nova@example.com", "code": second})
    assert r.status_code == 200


async def test_resend_does_not_reveal_accounts(client, no_cooldown):
    r = await client.post(RESEND, json={"email": "ninguem@example.com"})
    assert r.status_code == 202 and r.json()["debug_code"] is None
    # conta já confirmada: mesma resposta, nenhum código
    body = await signup(client)
    await client.post(VERIFY, json={"email": "nova@example.com", "code": body["debug_code"]})
    r = await client.post(RESEND, json={"email": "nova@example.com"})
    assert r.status_code == 202 and r.json()["debug_code"] is None


async def test_change_email_before_verifying(client, db):
    await signup(client, "errado@exmaple.com")
    await signup(client, "outra@example.com")
    payload = {"email": "errado@exmaple.com", "password": PASSWORD}

    r = await client.post(
        CHANGE, json={**payload, "password": "errada-123", "new_email": "a@b.com"}
    )
    assert r.status_code == 401
    r = await client.post(CHANGE, json={**payload, "new_email": "outra@example.com"})
    assert r.status_code == 409

    r = await client.post(CHANGE, json={**payload, "new_email": "certo@example.com"})
    assert r.status_code == 200, r.text
    assert r.json()["email"] == "certo@example.com"
    r = await client.post(
        VERIFY, json={"email": "certo@example.com", "code": r.json()["debug_code"]}
    )
    assert r.status_code == 200

    # depois de confirmado, não muda mais por aqui
    r = await client.post(
        CHANGE, json={"email": "certo@example.com", "password": PASSWORD, "new_email": "x@y.com"}
    )
    assert r.status_code == 409


async def test_password_reset_also_confirms_email(client, db, monkeypatch):
    await signup(client)
    r = await client.post("/api/v1/auth/password/forgot", json={"email": "nova@example.com"})
    code = r.json()["debug_code"]
    r = await client.post(
        "/api/v1/auth/password/reset",
        json={"email": "nova@example.com", "code": code, "new_password": "nova-senha-456"},
    )
    assert r.status_code == 200
    user = await db.scalar(select(User).where(User.email == "nova@example.com"))
    await db.refresh(user)
    assert user.email_verified is True


async def test_code_goes_to_log_only_without_smtp_outside_production(client, caplog, monkeypatch):
    monkeypatch.setattr(settings, "smtp_host", None)
    # O fileConfig do Alembic (rodado no início dos testes) desliga loggers existentes
    monkeypatch.setattr(logging.getLogger("combatspot.mail"), "disabled", False)
    with caplog.at_level(logging.WARNING, logger="combatspot.mail"):
        body = await signup(client)
    assert body["debug_code"] in caplog.text

    caplog.clear()
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "password_reset_debug", False)
    with caplog.at_level(logging.WARNING, logger="combatspot.mail"):
        r = await client.post(REGISTER, json=athlete_body("prod@example.com"))
    assert r.status_code == 201 and r.json()["debug_code"] is None
    # sem e-mail em produção: a conta existe e o app libera "Reenviar código" na hora
    assert r.json()["resend_in_seconds"] == 0
    assert "NÃO enviado" in caplog.text
    assert "código de confirmação é" not in caplog.text


def test_accounts_before_migration_stay_verified():
    """Contas que já existiam antes da 0009 continuam entrando; novas nascem false."""
    import asyncio

    import asyncpg
    from alembic.config import Config

    from alembic import command
    from tests.conftest import TEST_DB_URL

    url = TEST_DB_URL.rsplit("/", 1)[0] + "/combatspot_test_migracao"
    dsn = url.replace("+asyncpg", "")
    base = dsn.rsplit("/", 1)[0]

    async def sql(target: str, *queries: str):
        conn = await asyncpg.connect(target)
        try:
            return [await conn.fetchval(q) for q in queries]
        finally:
            await conn.close()

    name = "combatspot_test_migracao"
    asyncio.run(sql(f"{base}/postgres", f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
    asyncio.run(sql(f"{base}/postgres", f'CREATE DATABASE "{name}"'))
    try:
        cfg = Config("alembic.ini")
        cfg.attributes["database_url"] = url
        command.upgrade(cfg, "0008")
        asyncio.run(
            sql(
                dsn,
                "INSERT INTO users (email, password_hash, role) "
                "VALUES ('antiga@example.com', 'x', 'athlete')",
            )
        )
        command.upgrade(cfg, "head")
        old, default = asyncio.run(
            sql(
                dsn,
                "SELECT email_verified FROM users WHERE email = 'antiga@example.com'",
                "SELECT column_default FROM information_schema.columns "
                "WHERE table_name = 'users' AND column_name = 'email_verified'",
            )
        )
        assert old is True
        assert default == "false"
    finally:
        asyncio.run(sql(f"{base}/postgres", f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
