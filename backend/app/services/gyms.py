import re
import secrets
import unicodedata
import uuid
from datetime import UTC, datetime, time, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status
from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Event, EventOccurrence, FavoriteGym, Gym, User, gym_modalities
from app.models.enums import EventStatus, MediaPurpose, OccurrenceStatus
from app.schemas.catalog import ModalityBrief
from app.schemas.gym import (
    GymBrief,
    GymCreate,
    GymDirectoryItem,
    GymLookupOut,
    GymNearbyOut,
    GymOut,
    GymUpdate,
    VisitorFeeOut,
    clear_fee_details,
)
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


async def create_gym(db: AsyncSession, owner: User, data: GymCreate, *, commit: bool = True) -> Gym:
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
    if not commit:
        await db.flush()
        return gym
    await db.commit()
    await db.refresh(gym)
    return gym


async def update_gym(db: AsyncSession, gym: Gym, data: GymUpdate) -> Gym:
    changes = data.model_dump(exclude_unset=True)
    for field, purpose in (
        ("logo_id", MediaPurpose.GYM_LOGO),
        ("cover_id", MediaPurpose.GYM_COVER),
    ):
        if field not in changes:
            continue
        from app.services.media import require_active_asset

        media_id = changes.pop(field)
        if media_id is not None:
            owner = await db.get(User, gym.owner_user_id)
            await require_active_asset(db, media_id, owner, purpose)
        setattr(gym, field, media_id)
    if "modality_ids" in changes:
        gym.modalities = await catalog.load_modalities(db, changes.pop("modality_ids"))
    if "location" in changes:
        changes.pop("location")
        gym.location = to_wkt_point(data.location)
    if changes.get("state"):
        changes["state"] = changes["state"].upper()
    for key, value in changes.items():
        setattr(gym, key, value)
    clear_fee_details(gym)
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


def _text_filter(q: str):
    """Cada palavra precisa aparecer no nome, bairro ou cidade (sem diferenciar acento)."""
    columns = [Gym.name, Gym.neighborhood, Gym.city]
    conditions = []
    for term in q.split():
        pattern = func.unaccent(f"%{term}%")
        conditions.append(or_(*(func.unaccent(c).ilike(pattern) for c in columns)))
    return and_(*conditions)


async def lookup(db: AsyncSession, q: str, limit: int = 10) -> list[GymLookupOut]:
    """Autocomplete do cadastro do atleta ("Academia que frequenta")."""
    stmt = select(Gym).where(_text_filter(q)).order_by(Gym.name).limit(limit)
    return [
        GymLookupOut(id=g.id, name=g.name, neighborhood=g.neighborhood, city=g.city, state=g.state)
        for g in await db.scalars(stmt)
    ]


def _today_bounds(tz: str) -> tuple[datetime, datetime]:
    zone = ZoneInfo(tz)
    today = datetime.now(zone).date()
    start = datetime.combine(today, time.min, zone)
    return start.astimezone(UTC), (start + timedelta(days=1)).astimezone(UTC)


async def directory(
    db: AsyncSession,
    *,
    viewer: User,
    q: str | None,
    lat: float | None,
    lng: float | None,
    sort: Literal["distance", "name"],
    modality_id: int | None,
    favorites: bool,
    open_today_only: bool = False,
    tz: str,
    limit: int,
    offset: int,
) -> list[GymDirectoryItem]:
    """Diretório de academias: busca por nome/bairro/cidade ou ordem por proximidade."""
    now = datetime.now(UTC)
    day_start, day_end = _today_bounds(tz)
    upcoming = (
        select(EventOccurrence.starts_at)
        .join(Event, Event.id == EventOccurrence.event_id)
        .where(
            EventOccurrence.gym_id == Gym.id,
            EventOccurrence.status == OccurrenceStatus.SCHEDULED,
            Event.status == EventStatus.PUBLISHED,
        )
    )
    # Treino livre hoje que ainda não terminou
    open_today_cond = exists(
        upcoming.where(
            EventOccurrence.starts_at >= day_start,
            EventOccurrence.starts_at < day_end,
            EventOccurrence.ends_at > now,
        )
    )
    open_today = open_today_cond.label("open_mat_today")
    next_at = (
        upcoming.where(EventOccurrence.ends_at > now)
        .order_by(EventOccurrence.starts_at)
        .limit(1)
        .scalar_subquery()
        .label("next_occurrence_at")
    )
    has_point = lat is not None and lng is not None
    distance = func.ST_Distance(Gym.location, geog_point(lat, lng)) if has_point else None
    cols = [Gym, open_today, next_at]
    if distance is not None:
        cols.append(distance.label("distance_m"))
    stmt = select(*cols)
    if q:
        stmt = stmt.where(_text_filter(q))
    if modality_id is not None:
        stmt = stmt.where(
            exists().where(
                gym_modalities.c.gym_id == Gym.id, gym_modalities.c.modality_id == modality_id
            )
        )
    if open_today_only:
        stmt = stmt.where(open_today_cond)
    if favorites:
        stmt = stmt.where(
            exists().where(FavoriteGym.gym_id == Gym.id, FavoriteGym.athlete_id == viewer.id)
        )
    if sort == "distance" and distance is not None:
        stmt = stmt.order_by(distance, Gym.name)
    else:
        stmt = stmt.order_by(func.lower(func.unaccent(Gym.name)), Gym.id)
    stmt = stmt.limit(limit).offset(offset)
    items = []
    for row in (await db.execute(stmt)).all():
        gym, is_open, next_occ = row[0], row[1], row[2]
        dist = row[3] if distance is not None else None
        items.append(
            GymDirectoryItem(
                **gym_brief(gym).model_dump(),
                state=gym.state,
                instagram=gym.instagram,
                visitor_fee=gym.visitor_fee,
                modalities=[ModalityBrief.model_validate(m) for m in gym.modalities],
                distance_m=round(dist, 1) if dist is not None else None,
                open_mat_today=bool(is_open),
                next_occurrence_at=next_occ.astimezone(ZoneInfo(tz)) if next_occ else None,
            )
        )
    return items


def gym_brief(gym: Gym) -> GymBrief:
    return GymBrief(
        id=gym.id,
        name=gym.name,
        slug=gym.slug,
        neighborhood=gym.neighborhood,
        city=gym.city,
        location=to_latlng(gym.location),
        logo_url=media_url(gym.logo),
        cover_url=media_url(gym.cover),
        is_verified=gym.is_verified,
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
        head_instructor=gym.head_instructor,
        visitor_fee=gym.visitor_fee,
        visitor_fee_cents=gym.visitor_fee_cents,
        visitor_fee_payment=gym.visitor_fee_payment,
        pix_key=gym.pix_key,
        logo_url=media_url(gym.logo),
        cover_url=media_url(gym.cover),
        modalities=[ModalityBrief.model_validate(m) for m in gym.modalities],
    )


def full_address(gym: Gym) -> str:
    street = ", ".join(p for p in [gym.street, gym.number] if p)
    parts = [street, gym.complement, gym.neighborhood, f"{gym.city} - {gym.state}"]
    return " · ".join(p for p in parts if p)


def visitor_fee_out(gym: Gym) -> VisitorFeeOut | None:
    if gym.visitor_fee is None:
        return None
    return VisitorFeeOut(
        visitor_fee=gym.visitor_fee,
        visitor_fee_cents=gym.visitor_fee_cents,
        visitor_fee_payment=gym.visitor_fee_payment,
        pix_key=gym.pix_key,
    )
