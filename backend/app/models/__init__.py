"""Importa todos os models para que o Alembic enxergue o metadata completo."""

from app.models.athlete import AthleteModality, AthleteProfile
from app.models.attendance import Attendance
from app.models.catalog import EquipmentItem, Modality, ModalityRank
from app.models.event import Event, EventEquipment, EventOccurrence, event_modalities
from app.models.gym import FavoriteGym, Gym, gym_modalities
from app.models.media import GalleryPhoto, MediaAsset
from app.models.milestone import UserMilestone
from app.models.moderation import ContentReport, UserBlock
from app.models.notification import Notification, NotificationArea
from app.models.user import (
    ConsentRecord,
    EmailVerificationCode,
    PasswordResetCode,
    PushDevice,
    RefreshToken,
    User,
)

__all__ = [
    "AthleteModality",
    "AthleteProfile",
    "Attendance",
    "ConsentRecord",
    "ContentReport",
    "EmailVerificationCode",
    "EquipmentItem",
    "Event",
    "EventEquipment",
    "EventOccurrence",
    "FavoriteGym",
    "GalleryPhoto",
    "Gym",
    "MediaAsset",
    "Modality",
    "ModalityRank",
    "Notification",
    "NotificationArea",
    "PasswordResetCode",
    "PushDevice",
    "RefreshToken",
    "User",
    "UserBlock",
    "UserMilestone",
    "event_modalities",
    "gym_modalities",
]
