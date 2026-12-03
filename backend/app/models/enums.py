from enum import StrEnum


class UserRole(StrEnum):
    ATHLETE = "athlete"
    GYM = "gym"


class ModalityCategory(StrEnum):
    GRAPPLING = "grappling"
    STRIKING = "striking"
    HYBRID = "hybrid"


class TrainingType(StrEnum):
    OPEN_MAT = "open_mat"
    OPEN_SPARRING = "open_sparring"
    RANDORI_INTERCLUB = "randori_interclub"
    JOINT_TRAINING = "joint_training"


class SkillLevel(StrEnum):
    BEGINNER = "beginner"
    INTERMEDIATE = "intermediate"
    ADVANCED = "advanced"
    ALL_LEVELS = "all_levels"


class AccessMode(StrEnum):
    OPEN = "open"
    APPROVAL_REQUIRED = "approval_required"


class PriceType(StrEnum):
    FREE = "free"
    DAY_USE = "day_use"


class EventStatus(StrEnum):
    DRAFT = "draft"
    PUBLISHED = "published"
    CANCELLED = "cancelled"
    ARCHIVED = "archived"


class OccurrenceStatus(StrEnum):
    SCHEDULED = "scheduled"
    CANCELLED = "cancelled"
    FINISHED = "finished"


class AttendanceStatus(StrEnum):
    PENDING = "pending"
    CONFIRMED = "confirmed"
    REJECTED = "rejected"
    CANCELLED_BY_ATHLETE = "cancelled_by_athlete"
    REMOVED_BY_GYM = "removed_by_gym"


class CheckinMethod(StrEnum):
    GPS = "gps"
    QR_CODE = "qr_code"
    MANUAL = "manual"


class MediaPurpose(StrEnum):
    AVATAR = "avatar"
    GYM_LOGO = "gym_logo"
    GYM_COVER = "gym_cover"
    GALLERY = "gallery"


class Sex(StrEnum):
    MALE = "male"
    FEMALE = "female"


class VisitorFee(StrEnum):
    """Taxa de visitante da academia (open mat)."""

    FREE = "free"
    PAID = "paid"


class FeePayment(StrEnum):
    """Quando o visitante paga a taxa. O app não intermedeia pagamentos."""

    ON_SITE = "on_site"
    PIX_BEFORE = "pix_before"


class PhotoKind(StrEnum):
    OFFICIAL = "official"
    ATHLETE = "athlete"


class ContentStatus(StrEnum):
    PENDING_UPLOAD = "pending_upload"
    ACTIVE = "active"
    HIDDEN = "hidden"
    REMOVED = "removed"


class NotificationType(StrEnum):
    NEW_EVENT_NEARBY = "new_event_nearby"
    ATTENDANCE_REQUESTED = "attendance_requested"
    ATTENDANCE_APPROVED = "attendance_approved"
    ATTENDANCE_REJECTED = "attendance_rejected"
    OCCURRENCE_CANCELLED = "occurrence_cancelled"
    EVENT_UPDATED = "event_updated"
    EVENT_REMINDER = "event_reminder"
    NEW_OFFICIAL_PHOTOS = "new_official_photos"


class DevicePlatform(StrEnum):
    IOS = "ios"
    ANDROID = "android"


class ReportTargetType(StrEnum):
    PHOTO = "photo"
    GYM = "gym"
    EVENT = "event"
    USER = "user"


class ReportStatus(StrEnum):
    OPEN = "open"
    RESOLVED = "resolved"
    DISMISSED = "dismissed"
