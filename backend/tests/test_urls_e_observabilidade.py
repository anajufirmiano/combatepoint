"""URLs públicas das fotos em produção e log de requisições lentas."""

import asyncio
import logging

import pytest
from fastapi import APIRouter

from app.core.config import Settings, settings
from app.main import app

SECRET = "s" * 40


def prod(**kw) -> Settings:
    return Settings(_env_file=None, environment="production", jwt_secret=SECRET, **kw)


def test_real_public_url_is_kept():
    s = prod(public_base_url="https://combatepoint.autonflow.com.br")
    assert s.public_base_url == "https://combatepoint.autonflow.com.br"
    assert s.config_warnings == []


@pytest.mark.parametrize(
    "placeholder", ["https://api.seudominio.com.br", "", "http://localhost:8000"]
)
def test_placeholder_public_url_falls_back_to_api_domain(placeholder):
    s = prod(public_base_url=placeholder, api_domain="combatepoint.autonflow.com.br")
    assert s.public_base_url == "https://combatepoint.autonflow.com.br"
    assert "API_DOMAIN" in s.config_warnings[0]


def test_placeholder_without_valid_domain_refuses_to_start():
    for domain in (None, "api.seudominio.com.br"):
        with pytest.raises(ValueError, match="PUBLIC_BASE_URL"):
            prod(public_base_url="https://api.seudominio.com.br", api_domain=domain)


def test_placeholder_s3_public_url_refuses_to_start():
    with pytest.raises(ValueError, match="S3_PUBLIC_BASE_URL"):
        prod(
            public_base_url="https://combatepoint.autonflow.com.br",
            s3_public_base_url="https://fotos.seudominio.com.br",
        )


def test_development_keeps_localhost():
    assert Settings(_env_file=None).public_base_url == "http://localhost:8000"


async def test_upload_and_photo_urls_use_configured_domain(client, monkeypatch):
    """O link de envio e o de exibição saem do PUBLIC_BASE_URL, sem domínio fixo no código."""
    from app.services.storage import get_storage
    from tests.conftest import athlete_with_profile, upload_image

    monkeypatch.setattr(settings, "public_base_url", "https://combatepoint.autonflow.com.br")
    get_storage.cache_clear()
    try:
        storage = get_storage()
        ticket = storage.presign_upload("avatar/x.jpg", "image/jpeg", "mid")
        assert ticket.url.startswith("https://combatepoint.autonflow.com.br/api/v1/uploads/mid/")
        assert storage.public_url("avatar/x.jpg") == (
            "https://combatepoint.autonflow.com.br/media/avatar/x.jpg"
        )
    finally:
        monkeypatch.setattr(settings, "public_base_url", "http://test")
        get_storage.cache_clear()
    # e o fluxo real continua funcionando com a URL dos testes
    tokens = await athlete_with_profile(client)
    media = await upload_image(client, tokens, purpose="avatar")
    assert media["url"].startswith("http://test/media/avatar/")


slow = APIRouter()


@slow.get("/__teste/lento/{item_id}", include_in_schema=False)
async def _slow(item_id: int):
    await asyncio.sleep(0.05)
    return {"ok": item_id}


app.include_router(slow)


async def test_slow_request_is_logged(client, caplog, monkeypatch):
    logging.getLogger("combatspot.api").disabled = False  # o fileConfig do Alembic desliga
    monkeypatch.setattr(settings, "slow_request_ms", 10)
    with caplog.at_level(logging.WARNING, logger="combatspot.api"):
        r = await client.get("/__teste/lento/42?token=segredo")
    assert r.status_code == 200
    msgs = [r.getMessage() for r in caplog.records if "requisição lenta" in r.getMessage()]
    assert len(msgs) == 1, caplog.records
    assert msgs[0].startswith("requisição lenta: GET /__teste/lento/{item_id} ")
    assert " ms (status 200)" in msgs[0]
    assert "segredo" not in msgs[0] and "42" not in msgs[0]


async def test_fast_request_is_not_logged(client, caplog):
    logging.getLogger("combatspot.api").disabled = False
    assert settings.slow_request_ms == 2000
    with caplog.at_level(logging.WARNING, logger="combatspot.api"):
        await client.get("/api/v1/catalog/modalities")
    assert not [r for r in caplog.records if "requisição lenta" in r.getMessage()]
