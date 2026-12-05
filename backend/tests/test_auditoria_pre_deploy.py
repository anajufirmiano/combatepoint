"""Correções da auditoria pré-deploy: segredos, limites, LGPD, logs e /health."""

import logging

import pytest
from pydantic import ValidationError

from app.core import rate_limit
from app.core.config import DEV_JWT_SECRET, Settings, settings
from app.core.logging import RedactFilter, redact
from tests.conftest import auth, register

# --- Configuração de produção ---------------------------------------------------


def test_production_refuses_dev_secret():
    with pytest.raises(ValidationError):
        Settings(environment="production", jwt_secret=DEV_JWT_SECRET)
    with pytest.raises(ValidationError):
        Settings(environment="production", jwt_secret="curto")
    with pytest.raises(ValidationError):
        Settings(environment="production", jwt_secret="x" * 64, password_reset_debug=True)
    # em produção também precisa de uma URL pública real (as fotos usam essa URL)
    assert Settings(
        environment="production",
        jwt_secret="x" * 64,
        public_base_url="https://combatepoint.autonflow.com.br",
    ).is_production


# --- Limite de tentativas --------------------------------------------------------


async def test_login_is_rate_limited(client):
    await register(client, "alvo@example.com", "athlete")
    settings.rate_limit_enabled = True
    rate_limit.reset()
    codes = []
    for _ in range(12):
        r = await client.post(
            "/api/v1/auth/login", json={"email": "alvo@example.com", "password": "errada-123"}
        )
        codes.append(r.status_code)
    assert codes[:10] == [401] * 10
    assert codes[-1] == 429
    assert "Retry-After" in r.headers


async def test_forgot_password_is_rate_limited(client):
    settings.rate_limit_enabled = True
    rate_limit.reset()
    codes = [
        (
            await client.post("/api/v1/auth/password/forgot", json={"email": "x@example.com"})
        ).status_code
        for _ in range(7)
    ]
    assert codes[:5] == [202] * 5 and codes[-1] == 429


# --- Aceite dos termos e menores ----------------------------------------------------


async def test_register_requires_terms(client):
    r = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "sem-aceite@example.com",
            "password": "senha-forte-123",
            "role": "athlete",
            "full_name": "Sem Aceite",
            "birth_date": "1995-05-20",
            "sex": "male",
            "modality": {"modality_id": 1, "rank_id": 1},
        },
    )
    assert r.status_code == 422
    assert "Termos" in r.text


async def test_terms_are_recorded(client, db):
    from app.models import User

    tokens = await register(client, "aceitou@example.com", "athlete")
    assert tokens["user"]["terms_pending"] is False
    user = await db.get(User, tokens["user"]["id"])
    assert user.terms_version == settings.terms_version and user.terms_accepted_at


async def test_minor_needs_guardian_consent(client):
    from datetime import date

    birth = date(date.today().year - 14, 1, 1).isoformat()
    base = {
        "email": "menor@example.com",
        "password": "senha-forte-123",
        "role": "athlete",
        "accept_terms": True,
        "full_name": "Atleta Menor",
        "birth_date": birth,
        "sex": "female",
        "modality": {"modality_id": 1, "rank_id": 1},
    }
    r = await client.post("/api/v1/auth/register", json=base)
    assert r.status_code == 422 and "responsável" in r.text
    r = await client.post("/api/v1/auth/register", json={**base, "guardian_consent": True})
    assert r.status_code == 201, r.text


async def test_old_account_accepts_terms(client, db):
    from app.models import User

    tokens = await register(client, "antiga@example.com", "athlete")
    user = await db.get(User, tokens["user"]["id"])
    user.terms_version = None
    await db.commit()
    me = (await client.get("/api/v1/me", headers=auth(tokens))).json()
    assert me["terms_pending"] is True
    r = await client.post(
        "/api/v1/me/accept-terms", headers=auth(tokens), json={"accept_terms": False}
    )
    assert r.status_code == 422
    r = await client.post(
        "/api/v1/me/accept-terms", headers=auth(tokens), json={"accept_terms": True}
    )
    assert r.status_code == 200 and r.json()["terms_pending"] is False


async def test_legal_pages_are_public(client):
    for path in ("/legal/termos", "/legal/privacidade"):
        r = await client.get(path)
        assert r.status_code == 200 and "text/html" in r.headers["content-type"]
        assert "CombatePoint" in r.text


# --- Bloqueio no perfil -------------------------------------------------------------


async def test_blocked_user_cannot_see_profile(client):
    a = await register(client, "a@example.com", "athlete")
    b = await register(client, "b@example.com", "athlete")
    r = await client.post("/api/v1/me/blocks", headers=auth(a), json={"user_id": b["user"]["id"]})
    assert r.status_code == 204
    for viewer, target in ((a, b), (b, a)):
        r = await client.get(f"/api/v1/athletes/{target['user']['id']}", headers=auth(viewer))
        assert r.status_code == 404


# --- Logs e /health -------------------------------------------------------------------


def test_redact_hides_gps_and_tokens():
    line = '"GET /api/v1/occurrences/map?lat=-22.97&lng=-43.18&radius_km=10 HTTP/1.1" 200'
    out = redact(line)
    assert "-22.97" not in out and "-43.18" not in out and "radius_km=10" in out
    assert "abc.def" not in redact("PUT /api/v1/uploads/x/content?token=abc.def")
    assert "segredo" not in redact('{"password": "segredo"}')
    assert "eyJ" not in redact("Authorization: Bearer eyJhbGciOi.x.y")

    record = logging.LogRecord(
        "uvicorn.access", logging.INFO, "", 0, '%s - "%s %s"', ("1.2.3.4", "GET", line), None
    )
    RedactFilter().filter(record)
    assert "-22.97" not in record.getMessage()


async def test_health_checks_database(client):
    r = await client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "database": "ok"}
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers.get("x-request-id")
