import uuid
from decimal import Decimal

from sqlalchemy import CheckConstraint, ForeignKey, Index, Numeric, SmallInteger, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.models.types import GeoPoint


class AthleteProfile(TimestampMixin, Base):
    __tablename__ = "athlete_profiles"
    __table_args__ = (
        Index("ix_athlete_profiles_home_location", "home_location", postgresql_using="gist"),
        CheckConstraint(
            "approx_weight_kg IS NULL OR approx_weight_kg BETWEEN 30 AND 250", name="weight_range"
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    full_name: Mapped[str] = mapped_column(Text, nullable=False)
    avatar_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("media_assets.id", ondelete="SET NULL")
    )
    city: Mapped[str | None] = mapped_column(Text)
    neighborhood: Mapped[str | None] = mapped_column(Text)
    home_location = mapped_column(GeoPoint(), nullable=True)
    approx_weight_kg: Mapped[Decimal | None] = mapped_column(Numeric(5, 1))
    bio: Mapped[str | None] = mapped_column(Text)
    # Faixa ou nível de experiência, em texto curto (ex.: "Faixa azul", "Iniciante")
    experience_level: Mapped[str | None] = mapped_column(Text)

    user: Mapped["User"] = relationship(back_populates="athlete_profile")  # noqa: F821
    avatar: Mapped["MediaAsset | None"] = relationship(lazy="joined")  # noqa: F821
    modalities: Mapped[list["AthleteModality"]] = relationship(
        back_populates="athlete", cascade="all, delete-orphan", lazy="selectin"
    )


class AthleteModality(Base):
    __tablename__ = "athlete_modalities"
    __table_args__ = (
        CheckConstraint(
            "rank_id IS NOT NULL OR experience_months IS NOT NULL", name="rank_or_experience"
        ),
    )

    athlete_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("athlete_profiles.user_id", ondelete="CASCADE"), primary_key=True
    )
    modality_id: Mapped[int] = mapped_column(ForeignKey("modalities.id"), primary_key=True)
    rank_id: Mapped[int | None] = mapped_column(ForeignKey("modality_ranks.id"))
    experience_months: Mapped[int | None] = mapped_column(SmallInteger)

    athlete: Mapped[AthleteProfile] = relationship(back_populates="modalities")
    modality: Mapped["Modality"] = relationship(lazy="joined")  # noqa: F821
    rank: Mapped["ModalityRank | None"] = relationship(lazy="joined")  # noqa: F821
