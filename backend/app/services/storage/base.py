from dataclasses import dataclass
from typing import Protocol


@dataclass
class PresignedUpload:
    url: str
    method: str
    headers: dict[str, str]
    expires_in: int


@dataclass
class StoredObject:
    size_bytes: int
    content_type: str | None


class StorageBackend(Protocol):
    def presign_upload(self, key: str, content_type: str, media_id: str) -> PresignedUpload: ...

    def public_url(self, key: str) -> str: ...

    async def head(self, key: str) -> StoredObject | None: ...

    async def delete(self, key: str) -> None: ...
