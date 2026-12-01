from sqlalchemy import ForeignKey, SmallInteger, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, pg_enum
from app.models.enums import ModalityCategory


class Modality(Base):
    __tablename__ = "modalities"

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    slug: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[ModalityCategory] = mapped_column(
        pg_enum(ModalityCategory, "modality_category"), nullable=False
    )

    ranks: Mapped[list["ModalityRank"]] = relationship(
        back_populates="modality", order_by="ModalityRank.sort_order", lazy="selectin"
    )


class ModalityRank(Base):
    __tablename__ = "modality_ranks"
    __table_args__ = (UniqueConstraint("modality_id", "sort_order"),)

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    modality_id: Mapped[int] = mapped_column(
        ForeignKey("modalities.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    sort_order: Mapped[int] = mapped_column(SmallInteger, nullable=False)

    modality: Mapped[Modality] = relationship(back_populates="ranks")


class EquipmentItem(Base):
    __tablename__ = "equipment_items"

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    slug: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
