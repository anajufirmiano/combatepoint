import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.models.enums import MediaPurpose, PhotoKind

ImageType = Literal["image/jpeg", "image/png", "image/webp", "image/heic"]


class UploadRequest(BaseModel):
    purpose: MediaPurpose
    content_type: ImageType
    size_bytes: int = Field(gt=0)


class UploadTicket(BaseModel):
    media_id: uuid.UUID
    upload_url: str
    method: str
    headers: dict[str, str]
    expires_in: int


class UploadComplete(BaseModel):
    width: int | None = Field(default=None, gt=0, le=20000)
    height: int | None = Field(default=None, gt=0, le=20000)


class MediaOut(BaseModel):
    id: uuid.UUID
    purpose: MediaPurpose
    url: str | None
    width: int | None
    height: int | None


class PhotoCreate(BaseModel):
    media_ids: list[uuid.UUID] = Field(min_length=1, max_length=10)
    caption: str | None = Field(default=None, max_length=500)


class PhotoAuthor(BaseModel):
    user_id: uuid.UUID
    name: str
    avatar_url: str | None


class PhotoOut(BaseModel):
    id: uuid.UUID
    url: str | None
    width: int | None
    height: int | None
    caption: str | None
    kind: PhotoKind
    gym_id: uuid.UUID
    occurrence_id: uuid.UUID | None
    author: PhotoAuthor
    created_at: datetime


class PhotoPage(BaseModel):
    items: list[PhotoOut]
    next_cursor: str | None
