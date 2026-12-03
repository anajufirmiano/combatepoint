import uuid

from sqlalchemy import Boolean, Column, ForeignKey, Index, Integer, String, Table, Text, text
from sqlalchemy.dialects.postgresql import CITEXT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, CreatedAtMixin, TimestampMixin, UUIDPkMixin, pg_enum
from app.models.enums import FeePayment, VisitorFee
from app.models.types import GeoPoint

gym_modalities = Table(
    "gym_modalities",
    Base.metadata,
    Column("gym_id", ForeignKey("gyms.id", ondelete="CASCADE"), primary_key=True),
    Column("modality_id", ForeignKey("modalities.id"), primary_key=True),
)


class Gym(UUIDPkMixin, TimestampMixin, Base):
    __tablename__ = "gyms"
    __table_args__ = (
        Index("ix_gyms_location", "location", postgresql_using="gist"),
        Index(
            "ix_gyms_name_trgm",
            "name",
            postgresql_using="gin",
            postgresql_ops={"name": "gin_trgm_ops"},
        ),
    )

    owner_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    slug: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    logo_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("media_assets.id", ondelete="SET NULL")
    )
    # Foto de capa (tatame/fachada) mostrada nos cards e no topo da academia
    cover_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("media_assets.id", ondelete="SET NULL")
    )

    street: Mapped[str | None] = mapped_column(Text)
    number: Mapped[str | None] = mapped_column(Text)
    complement: Mapped[str | None] = mapped_column(Text)
    neighborhood: Mapped[str | None] = mapped_column(Text)
    city: Mapped[str] = mapped_column(Text, nullable=False)
    state: Mapped[str] = mapped_column(String(2), nullable=False)
    postal_code: Mapped[str | None] = mapped_column(Text)
    country: Mapped[str] = mapped_column(String(2), nullable=False, server_default="BR")
    location = mapped_column(GeoPoint(), nullable=False)

    phone: Mapped[str | None] = mapped_column(Text)
    whatsapp: Mapped[str | None] = mapped_column(Text)
    email: Mapped[str | None] = mapped_column(CITEXT)
    instagram: Mapped[str | None] = mapped_column(Text)
    website: Mapped[str | None] = mapped_column(Text)
    house_rules: Mapped[str | None] = mapped_column(Text)
    # Professor(a) responsável pelo tatame
    head_instructor: Mapped[str | None] = mapped_column(Text)
    # Taxa de visitante: None = não informado. Sem pagamento dentro do app.
    visitor_fee: Mapped[VisitorFee | None] = mapped_column(pg_enum(VisitorFee, "visitor_fee"))
    visitor_fee_cents: Mapped[int | None] = mapped_column(Integer)
    visitor_fee_payment: Mapped[FeePayment | None] = mapped_column(
        pg_enum(FeePayment, "fee_payment")
    )
    pix_key: Mapped[str | None] = mapped_column(Text)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))

    owner: Mapped["User"] = relationship(  # noqa: F821
        back_populates="gyms", foreign_keys=[owner_user_id]
    )
    logo: Mapped["MediaAsset | None"] = relationship(  # noqa: F821
        lazy="joined", foreign_keys=[logo_id]
    )
    cover: Mapped["MediaAsset | None"] = relationship(  # noqa: F821
        lazy="joined", foreign_keys=[cover_id]
    )
    modalities: Mapped[list["Modality"]] = relationship(  # noqa: F821
        secondary=gym_modalities, lazy="selectin", order_by="Modality.id"
    )


class FavoriteGym(CreatedAtMixin, Base):
    __tablename__ = "favorite_gyms"

    athlete_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("athlete_profiles.user_id", ondelete="CASCADE"), primary_key=True
    )
    gym_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("gyms.id", ondelete="CASCADE"), primary_key=True, index=True
    )
