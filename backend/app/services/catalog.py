from collections.abc import Iterable

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EquipmentItem, Modality, ModalityRank


async def load_modalities(db: AsyncSession, ids: Iterable[int]) -> list[Modality]:
    ids = sorted(set(ids))
    found = list(await db.scalars(select(Modality).where(Modality.id.in_(ids))))
    if len(found) != len(ids):
        missing = set(ids) - {m.id for m in found}
        raise HTTPException(422, f"Modalidade inexistente: {sorted(missing)}")
    return found


async def validate_equipment(db: AsyncSession, ids: Iterable[int]) -> None:
    ids = set(ids)
    found = set(await db.scalars(select(EquipmentItem.id).where(EquipmentItem.id.in_(ids))))
    if found != ids:
        raise HTTPException(422, f"Equipamento inexistente: {sorted(ids - found)}")


async def validate_rank(db: AsyncSession, modality_id: int, rank_id: int | None) -> None:
    if rank_id is None:
        return
    rank = await db.get(ModalityRank, rank_id)
    if rank is None or rank.modality_id != modality_id:
        raise HTTPException(
            422,
            f"Graduação {rank_id} não pertence à modalidade {modality_id}",
        )
