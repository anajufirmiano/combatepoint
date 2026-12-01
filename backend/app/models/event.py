import uuid
from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    Table,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPkMixin, pg_enum
from app.models.enums import (
    AccessMode,
    EventStatus,
    OccurrenceStatus,
    PriceType,
    SkillLevel,
    TrainingType,
)
from app.models.types import GeoPoint

event_modalities = Table(
    "event_modalities",
    Base.metadata,
    Column("event_id", ForeignKey("events.id", ondelete="CASCADE"), primary_key=True),
    Column("modality_id", ForeignKey("modalities.id"), primary_key=True),
    Index("ix_event_modalities_modality_event", "modality_id", "event_id"),
)


class Event(UUIDPkMixin, TimestampMixin, Base):
    """Regra do treino. As datas concretas ficam em EventOccurrence."""

    __tablename__ = "events"
    __table_args__ = (
        Index("ix_events_location", "location", postgresql_using="gist"),
        Index("ix_events_gym_status", "gym_id", "status"),
        CheckConstraint(
            "(price_type = 'free' AND price_cents IS NULL) "
            "OR (price_type = 'day_use' AND price_cents > 0)",
            name="price_consistency",
        ),
        CheckConstraint("duration_minutes BETWEEN 15 AND 720", name="duration_range"),
        CheckConstraint("capacity IS NULL OR capacity > 0", name="capacity_positive"),
    )

    gym_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("gyms.id", ondelete="CASCADE"), nullable=False
    )
    created_by: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    training_type: Mapped[TrainingType] = mapped_column(
        pg_enum(TrainingType, "training_type"), nullable=False
    )
    level: Mapped[SkillLevel] = mapped_column(
        pg_enum(SkillLevel, "skill_level"), nullable=False, server_default="all_levels"
    )
    access_mode: Mapped[AccessMode] = mapped_column(
        pg_enum(AccessMode, "access_mode"), nullable=False, server_default="open"
    )
    price_type: Mapped[PriceType] = mapped_column(
        pg_enum(PriceType, "price_type"), nullable=False, server_default="free"
    )
    price_cents: Mapped[int | None] = mapped_column(Integer)
    capacity: Mapped[int | None] = mapped_column(SmallInteger)
    safety_notes: Mapped[str | None] = mapped_column(Text)

    location = mapped_column(GeoPoint(), nullable=False)
    address_override: Mapped[str | None] = mapped_column(Text)
    timezone: Mapped[str] = mapped_column(Text, nullable=False, server_default="America/Sao_Paulo")

    first_starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    rrule: Mapped[str | None] = mapped_column(Text)  # NULL = evento único
    recurrence_until: Mapped[date | None] = mapped_column(Date)

    status: Mapped[EventStatus] = mapped_column(
        pg_enum(EventStatus, "event_status"), nullable=False, server_default="draft"
    )
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    gym: Mapped["Gym"] = relationship(lazy="joined")  # noqa: F821
    modalities: Mapped[list["Modality"]] = relationship(  # noqa: F821
        secondary=event_modalities, lazy="selectin", order_by="Modality.id"
    )
    equipment: Mapped[list["EventEquipment"]] = relationship(
        back_populates="event", cascade="all, delete-orphan", lazy="selectin"
    )
    occurrences: Mapped[list["EventOccurrence"]] = relationship(
        back_populates="event",
        cascade="all, delete-orphan",
        lazy="raise",
        passive_deletes=True,
    )

    @property
    def is_recurring(self) -> bool:
        return self.rrule is not None


class EventEquipment(Base):
    __tablename__ = "event_equipment"

    event_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("events.id", ondelete="CASCADE"), primary_key=True
    )
    equipment_id: Mapped[int] = mapped_column(ForeignKey("equipment_items.id"), primary_key=True)
    is_required: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )

    event: Mapped[Event] = relationship(back_populates="equipment")
    item: Mapped["EquipmentItem"] = relationship(lazy="joined")  # noqa: F821


class EventOccurrence(UUIDPkMixin, TimestampMixin, Base):
    """Data concreta de um treino. gym_id e location são denormalizados do evento.

    `original_starts_at` é a data gerada pela regra e nunca muda: ao remarcar só
    esta data (is_exception) ou cancelá-la, a linha continua ocupando a vaga da
    regra e o job de materialização não a recria.
    """

    __tablename__ = "event_occurrences"
    __table_args__ = (
        UniqueConstraint("event_id", "original_starts_at"),
        Index("ix_event_occurrences_location", "location", postgresql_using="gist"),
        Index(
            "ix_event_occurrences_starts_at_scheduled",
            "starts_at",
            postgresql_where=text("status = 'scheduled'"),
        ),
        Index("ix_event_occurrences_gym_starts_at", "gym_id", "starts_at"),
        CheckConstraint("ends_at > starts_at", name="ends_after_start"),
    )

    event_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("events.id", ondelete="CASCADE"), nullable=False
    )
    original_starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[OccurrenceStatus] = mapped_column(
        pg_enum(OccurrenceStatus, "occurrence_status"), nullable=False, server_default="scheduled"
    )
    is_exception: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    cancel_reason: Mapped[str | None] = mapped_column(Text)
    checkin_code: Mapped[str | None] = mapped_column(Text)
    confirmed_count: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    reminder_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    gym_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("gyms.id", ondelete="CASCADE"), nullable=False
    )
    location = mapped_column(GeoPoint(), nullable=False)

    event: Mapped[Event] = relationship(back_populates="occurrences", lazy="joined")
