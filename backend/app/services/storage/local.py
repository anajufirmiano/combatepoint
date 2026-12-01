"""Storage em disco para desenvolvimento e testes.

O 'upload pré-assinado' é um PUT na própria API com um token JWT de curta duração,
imitando o fluxo do S3 para o app não precisar de código diferente em dev.
"""

import asyncio
from datetime import UTC, datetime, timedelta
from pathlib import Path

import jwt

from app.core.config import settings
from app.services.storage.base import PresignedUpload, StoredObject

UPLOAD_TOKEN_TYPE = "upload"


def make_upload_token(media_id: str, key: str, content_type: str) -> str:
    now = datetime.now(UTC)
    payload = {
        "type": UPLOAD_TOKEN_TYPE,
        "mid": media_id,
        "key": key,
        "ct": content_type,
        "exp": now + timedelta(seconds=settings.upload_url_ttl_seconds),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def read_upload_token(token: str) -> dict:
    payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    if payload.get("type") != UPLOAD_TOKEN_TYPE:
        raise jwt.InvalidTokenError("not an upload token")
    return payload


class LocalStorage:
    def __init__(self, root: str, base_url: str):
        self.root = Path(root)
        self.base_url = base_url.rstrip("/")

    def path(self, key: str) -> Path:
        target = (self.root / key).resolve()
        if not target.is_relative_to(self.root.resolve()):
            raise ValueError("chave inválida")
        return target

    def presign_upload(self, key: str, content_type: str, media_id: str) -> PresignedUpload:
        token = make_upload_token(media_id, key, content_type)
        return PresignedUpload(
            url=f"{self.base_url}/api/v1/uploads/{media_id}/content?token={token}",
            method="PUT",
            headers={"Content-Type": content_type},
            expires_in=settings.upload_url_ttl_seconds,
        )

    def public_url(self, key: str) -> str:
        return f"{self.base_url}/media/{key}"

    async def write(self, key: str, data: bytes, content_type: str) -> None:
        def _write():
            target = self.path(key)
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            target.with_name(target.name + ".type").write_text(content_type)

        await asyncio.to_thread(_write)

    async def head(self, key: str) -> StoredObject | None:
        target = self.path(key)
        if not target.exists():
            return None
        meta = target.with_name(target.name + ".type")
        ctype = meta.read_text() if meta.exists() else None
        return StoredObject(size_bytes=target.stat().st_size, content_type=ctype)

    async def delete(self, key: str) -> None:
        target = self.path(key)
        for p in (target, target.with_name(target.name + ".type")):
            p.unlink(missing_ok=True)
