import re
import secrets
import unicodedata
import uuid

from fastapi import HTTPException, status
from sqlalchemy import exists, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Gym, User, gym_modalities
from app.models.enums import MediaPurpose
from app.schemas.catalog import ModalityBrief
from app.schemas.gym import GymBrief, GymCreate, GymNearbyOut, GymOut, GymUpdate
from app.services import catalog
from app.services.geo import geog_point, to_latlng, to_wkt_point
from app.services.storage import media_url


def slugify(text: str) -> str:
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-") or "academia"


async def _unique_slug(db: AsyncSession, name: str) -> str:
    base = slugify(name)
    slug = base
    while await db.scalar(select(exists().where(Gym.slug == slug))):
        slug = f"{base}-{secrets.token_hex(2)}"
    return slug


async def get_gym(db: AsyncSession, gym_id: uuid.UUID) -> Gym:
    gym = await db.get(Gym, gym_id)
    if gym is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Academia não encontrada")
    return gym


async def get_owned_gym(db: AsyncSession, gym_id: uuid.UUID, user: User) -> Gym:
    gym = await get_gym(db, gym_id)
    if gym.owner_user_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Você não gerencia esta academia")
    return gym


async def create_gym(db: AsyncSession, owner: User, data: GymCreate) -> Gym:
    modalities = await catalog.load_modalities(db, data.modality_ids)
    fields = data.model_dump(exclude={"modality_ids", "location"})
    fields["state"] = fields["state"].upper()
    gym = Gym(
        **fields,
        owner_user_id=owner.id,
        slug=await _unique_slug(db, data.name),
        location=to_wkt_point(data.location),
        modalities=modalities,
    )
    db.add(gym)
    await db.commit()
    await db.refresh(gym)
    return gym


async def update_gym(db: AsyncSession, gym: Gym, data: GymUpdate) -> Gym:
    changes = data.model_dump(exclude_unset=True)
    if "logo_id" in changes:
        from app.services.media import require_active_asset

        logo_id = changes.pop("logo_id")
        if logo_id is not None:
            owner = await db.get(User, gym.owner_user_id)
            await require_active_asset(db, logo_id, owner, MediaPurpose.GYM_LOGO)
        gym.logo_id = logo_id
    if "modality_ids" in changes:
        gym.modalities = await catalog.load_modalities(db, changes.pop("modality_ids"))
    if "location" in changes:
        changes.pop("location")
        gym.location = to_wkt_point(data.location)
    if changes.get("state"):
        changes["state"] = changes["state"].upper()
    for key, value in changes.items():
        setattr(gym, key, value)
    await db.commit()
    await db.refresh(gym)
    return gym


async def list_owned(db: AsyncSession, owner: User) -> list[Gym]:
    stmt = select(Gym).where(Gym.owner_user_id == owner.id).order_by(Gym.created_at)
    return list(await db.scalars(stmt))


async def nearby(
    db: AsyncSession,
    *,
    lat: float,
    lng: float,
    radius_m: float,
    q: str | None,
    modality_id: int | None,
    limit: int,
) -> list[GymNearbyOut]:
    me = geog_point(lat, lng)
    distance = func.ST_Distance(Gym.location, me).label("distance_m")
    stmt = (
        select(Gym, distance)
        .where(func.ST_DWithin(Gym.location, me, radius_m))
        .order_by(distance)
        .limit(limit)
    )
    if q:
        stmt = stmt.where(Gym.name.ilike(f"%{q}%"))
    if modality_id is not None:
        stmt = stmt.where(
            exists().where(
                gym_modalities.c.gym_id == Gym.id, gym_modalities.c.modality_id == modality_id
            )
        )
    rows = (await db.execute(stmt)).all()
    return [
        GymNearbyOut(
            **gym_brief(gym).model_dump(),
            distance_m=round(dist, 1),
            modalities=[ModalityBrief.model_validate(m) for m in gym.modalities],
        )
        for gym, dist in rows
    ]


def gym_brief(gym: Gym) -> GymBrief:
    return GymBrief(
        id=gym.id,
        name=gym.name,
        slug=gym.slug,
        neighborhood=gym.neighborhood,
        city=gym.city,
        location=to_latlng(gym.location),
        logo_url=media_url(gym.logo),
    )


def gym_out(gym: Gym) -> GymOut:
    return GymOut(
        id=gym.id,
        slug=gym.slug,
        owner_user_id=gym.owner_user_id,
        is_verified=gym.is_verified,
        name=gym.name,
        description=gym.description,
        street=gym.street,
        number=gym.number,
        complement=gym.complement,
        neighborhood=gym.neighborhood,
        city=gym.city,
        state=gym.state,
        postal_code=gym.postal_code,
        location=to_latlng(gym.location),
        phone=gym.phone,
        whatsapp=gym.whatsapp,
        email=gym.email,
        instagram=gym.instagram,
        website=gym.website,
        house_rules=gym.house_rules,
        logo_url=media_url(gym.logo),
        modalities=[ModalityBrief.model_validate(m) for m in gym.modalities],
    )


def full_address(gym: Gym) -> str:
    street = ", ".join(p for p in [gym.street, gym.number] if p)
    parts = [street, gym.complement, gym.neighborhood, f"{gym.city} - {gym.state}"]
    return " · ".join(p for p in parts if p)
