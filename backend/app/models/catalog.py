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
    # Rótulo do campo de graduação: "Faixa", "Prajied / Kruang", "Tempo de prática / Nível"
    rank_label: Mapped[str] = mapped_column(Text, nullable=False, server_default="Faixa")
    # Idade a partir da qual o atleta informa graus/tarjas (0 a 4); None = sem graus
    degrees_min_age: Mapped[int | None] = mapped_column(SmallInteger)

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
    # Faixa etária em que a graduação existe (anos completos); None = sem limite
    min_age: Mapped[int | None] = mapped_column(SmallInteger)
    max_age: Mapped[int | None] = mapped_column(SmallInteger)

    modality: Mapped[Modality] = relationship(back_populates="ranks")


class EquipmentItem(Base):
    __tablename__ = "equipment_items"

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    slug: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
