from functools import lru_cache

from app.core.config import settings
from app.services.storage.base import PresignedUpload, StorageBackend, StoredObject


@lru_cache
def get_storage() -> StorageBackend:
    if settings.storage_backend == "s3":
        from app.services.storage.s3 import S3Storage

        return S3Storage()
    from app.services.storage.local import LocalStorage

    return LocalStorage(settings.local_storage_dir, settings.public_base_url)


def media_url(asset) -> str | None:
    """URL pública de um MediaAsset ativo (ou None)."""
    if asset is None or asset.status.value != "active":
        return None
    return get_storage().public_url(asset.storage_key)


__all__ = ["PresignedUpload", "StorageBackend", "StoredObject", "get_storage", "media_url"]
