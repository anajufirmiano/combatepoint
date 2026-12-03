"""Regras de graduação por modalidade e idade (faixas, prajied e níveis do boxe).

O catálogo (modalities/modality_ranks) guarda a faixa etária de cada graduação
e a partir de que idade a modalidade usa graus/tarjas. Aqui ficam as contas.
"""

from datetime import date
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Modality, ModalityRank
from app.schemas.athlete import AthleteModalityIn

TZ = ZoneInfo("America/Sao_Paulo")


def today() -> date:
    from datetime import datetime

    return datetime.now(TZ).date()


def age_on(birth: date, on: date) -> int:
    """Idade em anos completos na data `on`."""
    return on.year - birth.year - ((on.month, on.day) < (birth.month, birth.day))


def age_of(birth: date | None) -> int | None:
    return age_on(birth, today()) if birth else None


def rank_fits_age(rank: ModalityRank, age: int) -> bool:
    if rank.min_age is not None and age < rank.min_age:
        return False
    return not (rank.max_age is not None and age > rank.max_age)


def check_age(birth: date) -> int:
    age = age_of(birth)
    if age is None or age < 4 or age > 100:
        raise HTTPException(422, "Data de nascimento inválida")
    return age


async def validate_modalities(
    db: AsyncSession, items: list[AthleteModalityIn], birth: date
) -> None:
    """Graduação obrigatória onde há graduação, compatível com a idade; graus só onde valem."""
    age = check_age(birth)
    ids = [m.modality_id for m in items]
    if len(ids) != len(set(ids)):
        raise HTTPException(422, "Modalidade repetida")
    modalities = {m.id: m for m in await db.scalars(select(Modality).where(Modality.id.in_(ids)))}
    missing = set(ids) - set(modalities)
    if missing:
        raise HTTPException(422, f"Modalidade inexistente: {sorted(missing)}")
    for item in items:
        mod = modalities[item.modality_id]
        label = mod.rank_label.lower()
        if not mod.ranks:
            if item.rank_id is not None or item.degree is not None:
                raise HTTPException(422, f"{mod.name} não tem graduação")
            continue
        rank = next((r for r in mod.ranks if r.id == item.rank_id), None)
        if rank is None:
            raise HTTPException(422, f"Escolha a {label} em {mod.name}")
        if not rank_fits_age(rank, age):
            raise HTTPException(422, f"{rank.name} não é uma {label} de {mod.name} para {age} anos")
        if item.degree is not None and (mod.degrees_min_age is None or age < mod.degrees_min_age):
            raise HTTPException(422, f"Graus/tarjas não se aplicam a {mod.name} nessa idade")
