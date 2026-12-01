"""Fluxo de upload contra uma API S3 simulada (moto), como em produção com S3/R2."""

import httpx
import pytest
from moto.server import ThreadedMotoServer

from app.core.config import settings
from app.services.storage import get_storage
from tests.conftest import athlete_with_profile, auth


@pytest.fixture
def s3_backend():
    server = ThreadedMotoServer(ip_address="127.0.0.1", port=0)
    server.start()
    host, port = server.get_host_and_port()
    saved = {
        k: getattr(settings, k)
        for k in (
            "storage_backend",
            "s3_endpoint_url",
            "s3_access_key",
            "s3_secret_key",
            "s3_region",
            "s3_public_base_url",
        )
    }
    settings.storage_backend = "s3"
    settings.s3_endpoint_url = f"http://{host}:{port}"
    settings.s3_access_key = settings.s3_secret_key = "testing"
    settings.s3_region = "us-east-1"
    settings.s3_public_base_url = None
    get_storage.cache_clear()
    get_storage().client.create_bucket(Bucket=settings.s3_bucket)
    yield
    for k, v in saved.items():
        setattr(settings, k, v)
    get_storage.cache_clear()
    server.stop()


async def test_presigned_upload_to_s3(client, s3_backend):
    athlete = await athlete_with_profile(client)
    data = b"\xff\xd8" + b"0" * 2048
    r = await client.post(
        "/api/v1/uploads",
        headers=auth(athlete),
        json={"purpose": "gallery", "content_type": "image/jpeg", "size_bytes": len(data)},
    )
    ticket = r.json()
    assert ticket["upload_url"].startswith(settings.s3_endpoint_url)
    assert "X-Amz-Signature" in ticket["upload_url"]

    # antes de enviar, confirmar falha
    r = await client.post(
        f"/api/v1/uploads/{ticket['media_id']}/complete", headers=auth(athlete), json={}
    )
    assert r.status_code == 409

    # o app envia direto ao bucket
    async with httpx.AsyncClient() as s3:
        put = await s3.put(ticket["upload_url"], content=data, headers=ticket["headers"])
    assert put.status_code == 200

    r = await client.post(
        f"/api/v1/uploads/{ticket['media_id']}/complete",
        headers=auth(athlete),
        json={"width": 800, "height": 600},
    )
    assert r.status_code == 200, r.text
    url = r.json()["url"]
    async with httpx.AsyncClient() as s3:
        got = await s3.get(url)
    assert got.status_code == 200 and got.content == data
