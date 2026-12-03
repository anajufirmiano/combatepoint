"""Ranking de atletas e academias.

Atletas: 10 pontos por check-in validado (presença confirmada com check-in)
e mais 5 pontos por academia diferente visitada além da primeira.

Academias: 20 pontos por treino livre realizado (já terminou, não foi cancelado
e teve pelo menos um check-in) e mais 5 pontos por check-in recebido.

Empates dividem a posição (1, 2, 2, 4). O modo mensal vale para o mês atual
ou para um mês anterior (`month=AAAA-MM`), do dia 1 às 00:00 até o dia 1 do
mês seguinte, no fuso do app.
"""

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import AthleteProfile, Attendance, EventOccurrence, Gym, MediaAsset, User
from app.models.enums import AttendanceStatus, OccurrenceStatus, UserRole
from app.schemas.ranking import (
    AthleteRankingEntry,
    AthleteRankingOut,
    GymRankingEntry,
    GymRankingOut,
    RankingPeriod,
)
from app.services.storage import media_url

POINTS_PER_CHECKIN = 10
POINTS_PER_EXTRA_GYM = 5
POINTS_PER_OPEN_MAT = 20
POINTS_PER_CHECKIN_RECEIVED = 5


def month_start(now: datetime | None = None, tz: str | None = None) -> datetime:
    zone = ZoneInfo(tz or settings.default_timezone)
    local = (now or datetime.now(UTC)).astimezone(zone)
    return local.replace(day=1, hour=0, minute=0, second=0, microsecond=0).astimezone(UTC)


Window = tuple[datetime | None, datetime | None]


def parse_month(value: str) -> tuple[int, int]:
    """ "2026-11" -> (2026, 11). Levanta ValueError se o formato for outro."""
    year, month = value.split("-")
    y, m = int(year), int(month)
    if len(year) != 4 or not 1 <= m <= 12:
        raise ValueError(value)
    return y, m


def month_window(year: int, month: int, tz: str | None = None) -> Window:
    """Do dia 1 às 00:00 até o dia 1 do mês seguinte, no fuso do app."""
    zone = ZoneInfo(tz or settings.default_timezone)
    start = datetime(year, month, 1, tzinfo=zone)
    end = datetime(year + (month == 12), month % 12 + 1, 1, tzinfo=zone)
    return start.astimezone(UTC), end.astimezone(UTC)


def current_month(now: datetime | None = None, tz: str | None = None) -> str:
    zone = ZoneInfo(tz or settings.default_timezone)
    return (now or datetime.now(UTC)).astimezone(zone).strftime("%Y-%m")


def window_for(period: RankingPeriod, month: str | None) -> tuple[Window, str | None]:
    if period == "all":
        return (None, None), None
    label = month or current_month()
    return month_window(*parse_month(label)), label


def _validated_checkins(window: Window):
    start, end = window
    cond = [
        Attendance.checked_in_at.is_not(None),
        Attendance.status == AttendanceStatus.CONFIRMED,
    ]
    if start is not None:
        cond.append(Attendance.checked_in_at >= start)
    if end is not None:
        cond.append(Attendance.checked_in_at < end)
    return cond


def _ranked_athletes(window: Window):
    trainings = func.count(Attendance.id)
    gyms = func.count(distinct(EventOccurrence.gym_id))
    points = trainings * POINTS_PER_CHECKIN + (gyms - 1) * POINTS_PER_EXTRA_GYM
    stats = (
        select(
            Attendance.athlete_id.label("athlete_id"),
            trainings.label("trainings"),
            gyms.label("distinct_gyms"),
            points.label("points"),
        )
        .join(EventOccurrence, EventOccurrence.id == Attendance.occurrence_id)
        .where(*_validated_checkins(window))
        .group_by(Attendance.athlete_id)
        .subquery()
    )
    home_gym = select(Gym.name).where(Gym.id == User.home_gym_id).scalar_subquery()
    return (
        select(
            func.rank().over(order_by=stats.c.points.desc()).label("position"),
            stats.c.athlete_id,
            AthleteProfile.full_name,
            AthleteProfile.avatar_id,
            func.coalesce(home_gym, User.home_gym_name).label("home_gym_name"),
            stats.c.trainings,
            stats.c.distinct_gyms,
            stats.c.points,
        )
        .join(AthleteProfile, AthleteProfile.user_id == stats.c.athlete_id)
        .join(User, User.id == stats.c.athlete_id)
        .subquery()
    )


def _athlete_entry(row) -> AthleteRankingEntry:
    return AthleteRankingEntry(
        position=row.position,
        athlete_id=row.athlete_id,
        name=row.full_name,
        avatar_url=media_url(row.MediaAsset),
        home_gym_name=row.home_gym_name,
        trainings=row.trainings,
        distinct_gyms=row.distinct_gyms,
        points=row.points,
    )


async def athletes(
    db: AsyncSession, viewer: User, period: RankingPeriod, limit: int, month: str | None = None
) -> AthleteRankingOut:
    window, label = window_for(period, month)
    r = _ranked_athletes(window)
    base = select(r, MediaAsset).outerjoin(MediaAsset, MediaAsset.id == r.c.avatar_id)
    rows = (await db.execute(base.order_by(r.c.position, r.c.full_name).limit(limit))).all()
    me = None
    if viewer.role == UserRole.ATHLETE:
        row = (await db.execute(base.where(r.c.athlete_id == viewer.id))).first()
        me = _athlete_entry(row) if row else None
    return AthleteRankingOut(
        period=period, month=label, entries=[_athlete_entry(x) for x in rows], me=me
    )


def _ranked_gyms(window: Window):
    now = datetime.now(UTC)
    checkins_q = (
        select(
            EventOccurrence.gym_id.label("gym_id"),
            func.count(Attendance.id).label("checkins"),
        )
        .join(EventOccurrence, EventOccurrence.id == Attendance.occurrence_id)
        .where(*_validated_checkins(window))
        .group_by(EventOccurrence.gym_id)
        .subquery()
    )
    had_checkin = (
        select(Attendance.id)
        .where(
            Attendance.occurrence_id == EventOccurrence.id,
            Attendance.checked_in_at.is_not(None),
            Attendance.status == AttendanceStatus.CONFIRMED,
        )
        .exists()
    )
    held_cond = [
        EventOccurrence.status != OccurrenceStatus.CANCELLED,
        EventOccurrence.ends_at <= now,
        had_checkin,
    ]
    start, end = window
    if start is not None:
        held_cond.append(EventOccurrence.starts_at >= start)
    if end is not None:
        held_cond.append(EventOccurrence.starts_at < end)
    held_q = (
        select(EventOccurrence.gym_id.label("gym_id"), func.count().label("held"))
        .where(*held_cond)
        .group_by(EventOccurrence.gym_id)
        .subquery()
    )
    held = func.coalesce(held_q.c.held, 0)
    checkins = func.coalesce(checkins_q.c.checkins, 0)
    points = held * POINTS_PER_OPEN_MAT + checkins * POINTS_PER_CHECKIN_RECEIVED
    return (
        select(
            func.rank().over(order_by=points.desc()).label("position"),
            Gym.id.label("gym_id"),
            Gym.name,
            Gym.neighborhood,
            Gym.city,
            Gym.logo_id,
            held.label("open_mats_held"),
            checkins.label("checkins_received"),
            points.label("points"),
        )
        .outerjoin(held_q, held_q.c.gym_id == Gym.id)
        .outerjoin(checkins_q, checkins_q.c.gym_id == Gym.id)
        .where(points > 0)
        .subquery()
    )


def _gym_entry(row) -> GymRankingEntry:
    return GymRankingEntry(
        position=row.position,
        gym_id=row.gym_id,
        name=row.name,
        neighborhood=row.neighborhood,
        city=row.city,
        logo_url=media_url(row.MediaAsset),
        open_mats_held=row.open_mats_held,
        checkins_received=row.checkins_received,
        points=row.points,
    )


async def gyms(
    db: AsyncSession, viewer: User, period: RankingPeriod, limit: int, month: str | None = None
) -> GymRankingOut:
    window, label = window_for(period, month)
    r = _ranked_gyms(window)
    base = select(r, MediaAsset).outerjoin(MediaAsset, MediaAsset.id == r.c.logo_id)
    rows = (await db.execute(base.order_by(r.c.position, r.c.name).limit(limit))).all()
    me = None
    if viewer.role == UserRole.GYM:
        owned = select(Gym.id).where(Gym.owner_user_id == viewer.id)
        row = (
            await db.execute(base.where(r.c.gym_id.in_(owned)).order_by(r.c.position).limit(1))
        ).first()
        me = _gym_entry(row) if row else None
    return GymRankingOut(period=period, month=label, entries=[_gym_entry(x) for x in rows], me=me)
