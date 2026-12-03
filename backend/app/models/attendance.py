import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPkMixin, pg_enum
from app.models.enums import AttendanceStatus, CheckinMethod
from app.models.types import GeoPoint


class Attendance(UUIDPkMixin, TimestampMixin, Base):
    """'Eu vou' de um atleta em uma ocorrência, com aprovação e check-in."""

    __tablename__ = "attendances"
    __table_args__ = (
        UniqueConstraint("occurrence_id", "athlete_id"),
        Index("ix_attendances_occurrence_status", "occurrence_id", "status"),
        Index("ix_attendances_athlete_status", "athlete_id", "status"),
        Index(
            "ix_attendances_checked_in_at",
            "checked_in_at",
            postgresql_where=text("checked_in_at IS NOT NULL"),
        ),
    )

    occurrence_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("event_occurrences.id", ondelete="CASCADE"), nullable=False
    )
    athlete_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("athlete_profiles.user_id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[AttendanceStatus] = mapped_column(
        pg_enum(AttendanceStatus, "attendance_status"), nullable=False
    )
    athlete_message: Mapped[str | None] = mapped_column(Text)
    equipment_ack: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    decided_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    rejection_reason: Mapped[str | None] = mapped_column(Text)

    checked_in_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    checkin_method: Mapped[CheckinMethod | None] = mapped_column(
        pg_enum(CheckinMethod, "checkin_method")
    )
    checkin_location = mapped_column(GeoPoint(), nullable=True)
