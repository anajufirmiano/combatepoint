import uuid

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, CreatedAtMixin, UUIDPkMixin, pg_enum
from app.models.enums import ContentStatus, MediaPurpose, PhotoKind


class MediaAsset(UUIDPkMixin, CreatedAtMixin, Base):
    """Arquivo físico no storage (S3/R2/local)."""

    __tablename__ = "media_assets"

    owner_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    purpose: Mapped[MediaPurpose] = mapped_column(
        pg_enum(MediaPurpose, "media_purpose"), nullable=False
    )
    storage_key: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    content_type: Mapped[str | None] = mapped_column(Text)
    size_bytes: Mapped[int | None] = mapped_column(Integer)
    width: Mapped[int | None] = mapped_column(Integer)
    height: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[ContentStatus] = mapped_column(
        pg_enum(ContentStatus, "content_status"),
        nullable=False,
        server_default=ContentStatus.PENDING_UPLOAD.value,
    )


class GalleryPhoto(UUIDPkMixin, CreatedAtMixin, Base):
    """Publicação social de uma foto na galeria da academia e/ou do treino."""

    __tablename__ = "gallery_photos"
    __table_args__ = (
        CheckConstraint(
            "kind = 'official' OR occurrence_id IS NOT NULL", name="athlete_photo_needs_occurrence"
        ),
        Index(
            "ix_gallery_photos_occurrence_created",
            "occurrence_id",
            text("created_at DESC"),
        ),
        Index(
            "ix_gallery_photos_gym_created_active",
            "gym_id",
            text("created_at DESC"),
            postgresql_where=text("status = 'active'"),
        ),
    )

    media_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("media_assets.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    gym_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("gyms.id", ondelete="CASCADE"), nullable=False
    )
    occurrence_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("event_occurrences.id", ondelete="SET NULL")
    )
    author_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[PhotoKind] = mapped_column(pg_enum(PhotoKind, "photo_kind"), nullable=False)
    caption: Mapped[str | None] = mapped_column(Text)
    status: Mapped[ContentStatus] = mapped_column(
        pg_enum(ContentStatus, "content_status"),
        nullable=False,
        server_default=ContentStatus.ACTIVE.value,
    )

    media: Mapped[MediaAsset] = relationship(lazy="joined")
