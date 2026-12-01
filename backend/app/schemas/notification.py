import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.models.enums import DevicePlatform, NotificationType, TrainingType
from app.schemas.common import LatLng


class PushDeviceIn(BaseModel):
    expo_push_token: str = Field(pattern=r"^(ExponentPushToken|ExpoPushToken)\[.+\]$")
    platform: DevicePlatform


class PushDeviceDelete(BaseModel):
    expo_push_token: str


class NotificationAreaIn(BaseModel):
    label: str | None = Field(default=None, max_length=60)
    center: LatLng
    radius_km: float = Field(ge=1, le=50)
    modality_ids: list[int] = []
    training_types: list[TrainingType] = []
    is_active: bool = True


class NotificationAreaUpdate(BaseModel):
    label: str | None = Field(default=None, max_length=60)
    center: LatLng | None = None
    radius_km: float | None = Field(default=None, ge=1, le=50)
    modality_ids: list[int] | None = None
    training_types: list[TrainingType] | None = None
    is_active: bool | None = None


class NotificationAreaOut(BaseModel):
    id: uuid.UUID
    label: str | None
    center: LatLng
    radius_km: float
    modality_ids: list[int]
    training_types: list[TrainingType]
    is_active: bool


class NotificationOut(BaseModel):
    id: uuid.UUID
    type: NotificationType
    title: str
    body: str | None
    data: dict | None
    read_at: datetime | None
    created_at: datetime


class NotificationPage(BaseModel):
    items: list[NotificationOut]
    next_cursor: str | None
    unread_count: int


class MarkReadIn(BaseModel):
    ids: list[uuid.UUID] = []
    all: bool = False


class UnreadCount(BaseModel):
    unread_count: int
