import uuid
from datetime import datetime

from sqlalchemy import (
    ARRAY,
    Boolean,
    CheckConstraint,
    Computed,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, CreatedAtMixin, UUIDPkMixin, pg_enum
from app.models.enums import NotificationType, TrainingType
from app.models.types import GeoPoint, GeoPolygon


class NotificationArea(UUIDPkMixin, CreatedAtMixin, Base):
    """Região onde o usuário quer ser avisado de treinos novos.

    `coverage` é o círculo (centro + raio) já calculado como polígono, para que
    'quem avisar deste evento?' seja um ST_Intersects indexado por GIST.
    """

    __tablename__ = "notification_areas"
    __table_args__ = (
        CheckConstraint("radius_m BETWEEN 1000 AND 50000", name="radius_range"),
        Index(
            "ix_notification_areas_coverage_active",
            "coverage",
            postgresql_using="gist",
            postgresql_where=text("is_active"),
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    label: Mapped[str | None] = mapped_column(Text)
    center = mapped_column(GeoPoint(), nullable=False)
    radius_m: Mapped[int] = mapped_column(Integer, nullable=False)
    coverage = mapped_column(
        GeoPolygon(),
        Computed("ST_Buffer(center, radius_m::double precision)", persisted=True),
    )
    modality_ids: Mapped[list[int]] = mapped_column(
        ARRAY(SmallInteger), nullable=False, server_default="{}"
    )
    training_types: Mapped[list[TrainingType]] = mapped_column(
        ARRAY(pg_enum(TrainingType, "training_type")), nullable=False, server_default="{}"
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )


class Notification(UUIDPkMixin, CreatedAtMixin, Base):
    __tablename__ = "notifications"
    __table_args__ = (
        Index("ix_notifications_user_created", "user_id", text("created_at DESC")),
        Index("ix_notifications_user_unread", "user_id", postgresql_where=text("read_at IS NULL")),
        Index(
            "ix_notifications_unpushed", "created_at", postgresql_where=text("pushed_at IS NULL")
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    type: Mapped[NotificationType] = mapped_column(
        pg_enum(NotificationType, "notification_type"), nullable=False
    )
    title: Mapped[str] = mapped_column(Text, nullable=False)
    body: Mapped[str | None] = mapped_column(Text)
    data: Mapped[dict | None] = mapped_column(JSONB)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    pushed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
