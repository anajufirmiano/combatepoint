from datetime import UTC, datetime

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import contains_eager

from app.models import Event, EventOccurrence, FavoriteGym, Gym, User
from app.models.enums import EventStatus, OccurrenceStatus
from app.schemas.event import FavoriteGymOut
from app.services.gyms import gym_brief
from app.services.occurrences import occurrence_out


async def add(db: AsyncSession, athlete: User, gym: Gym) -> None:
    await db.execute(
        insert(FavoriteGym).values(athlete_id=athlete.id, gym_id=gym.id).on_conflict_do_nothing()
    )
    await db.commit()


async def remove(db: AsyncSession, athlete: User, gym: Gym) -> None:
    await db.execute(
        delete(FavoriteGym).where(
            FavoriteGym.athlete_id == athlete.id, FavoriteGym.gym_id == gym.id
        )
    )
    await db.commit()


async def is_favorite(db: AsyncSession, athlete: User, gym: Gym) -> bool:
    return await db.get(FavoriteGym, (athlete.id, gym.id)) is not None


async def list_favorites(db: AsyncSession, athlete: User) -> list[FavoriteGymOut]:
    rows = (
        await db.execute(
            select(FavoriteGym, Gym)
            .join(Gym, Gym.id == FavoriteGym.gym_id)
            .where(FavoriteGym.athlete_id == athlete.id)
            .order_by(FavoriteGym.created_at.desc())
        )
    ).all()
    out = []
    for fav, gym in rows:
        next_occ = await db.scalar(
            select(EventOccurrence)
            .join(EventOccurrence.event)
            .options(contains_eager(EventOccurrence.event))
            .where(
                EventOccurrence.gym_id == gym.id,
                EventOccurrence.status == OccurrenceStatus.SCHEDULED,
                EventOccurrence.starts_at >= datetime.now(UTC),
                Event.status == EventStatus.PUBLISHED,
            )
            .order_by(EventOccurrence.starts_at)
            .limit(1)
        )
        out.append(
            FavoriteGymOut(
                gym=gym_brief(gym),
                favorited_at=fav.created_at,
                next_occurrence=occurrence_out(next_occ) if next_occ else None,
            )
        )
    return out
