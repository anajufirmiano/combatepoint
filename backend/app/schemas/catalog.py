from app.models.enums import ModalityCategory
from app.schemas.common import ORMModel


class RankOut(ORMModel):
    id: int
    name: str
    sort_order: int
    min_age: int | None = None
    max_age: int | None = None


class ModalityOut(ORMModel):
    id: int
    slug: str
    name: str
    category: ModalityCategory
    rank_label: str
    degrees_min_age: int | None = None
    ranks: list[RankOut]


class ModalityBrief(ORMModel):
    id: int
    slug: str
    name: str
    category: ModalityCategory


class EquipmentOut(ORMModel):
    id: int
    slug: str
    name: str
