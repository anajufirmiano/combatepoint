from fastapi import APIRouter
from sqlalchemy import select

from app.core.deps import DB
from app.models import EquipmentItem, Modality
from app.schemas.catalog import EquipmentOut, ModalityOut

router = APIRouter(prefix="/catalog", tags=["catalog"])


@router.get("/modalities", response_model=list[ModalityOut])
async def list_modalities(db: DB):
    return list(await db.scalars(select(Modality).order_by(Modality.id)))


@router.get("/equipment", response_model=list[EquipmentOut])
async def list_equipment(db: DB):
    return list(await db.scalars(select(EquipmentItem).order_by(EquipmentItem.id)))
