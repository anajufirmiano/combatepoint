"""Conquistas de check-in: marcos de open mats validados (1, 5, 10, 25, 50, 100).

Conta só check-ins validados (GPS, QR ou confirmação manual da academia) em treinos
do tipo open mat: o foco do CombatePoint. Outros tipos de treino não contam nem disparam.
Os dias corridos vão do dia do primeiro check-in ao dia do atual, no fuso do app,
com mínimo de 1 (o primeiro open mat conta como "em 1 dia").
"""

import uuid
from dataclasses import dataclass
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import Attendance, Event, EventOccurrence, UserMilestone
from app.models.enums import TrainingType
from app.schemas.milestone import UnlockedMilestoneOut


@dataclass(frozen=True)
class Milestone:
    threshold: int
    title: str
    message: str

    @property
    def code(self) -> str:
        return f"open_mats_{self.threshold}"


MILESTONES: tuple[Milestone, ...] = (
    Milestone(
        1, "Primeiro open mat", "Todo caminho começa no primeiro treino. Bem-vindo ao tatame!"
    ),
    Milestone(5, "5 open mats", "Cinco treinos fora de casa. O tatame já sabe seu nome."),
    Milestone(
        10, "10 open mats", "Dois dígitos! Constância é o que separa quem treina de quem evolui."
    ),
    Milestone(
        25, "25 open mats", "Vinte e cinco rolas de respeito. Você virou figurinha carimbada."
    ),
    Milestone(50, "50 open mats", "Meio centenário de open mats. Disciplina de quem não para."),
    Milestone(
        100, "100 open mats", "Cem open mats. Lenda do tatame: a comunidade inteira te conhece."
    ),
)
BY_CODE = {m.code: m for m in MILESTONES}


def days_between(first: datetime, current: datetime) -> int:
    tz = ZoneInfo(settings.default_timezone)
    return max(1, (current.astimezone(tz).date() - first.astimezone(tz).date()).days)


def milestone_out(row: UserMilestone) -> UnlockedMilestoneOut:
    m = BY_CODE[row.milestone_code]
    return UnlockedMilestoneOut(
        code=row.milestone_code,
        title=m.title,
        message=m.message,
        checkin_count=row.checkin_count,
        days_since_first_checkin=row.days_since_first_checkin,
        unlocked_at=row.unlocked_at,
    )


def counts_for_milestones(occ: EventOccurrence) -> bool:
    return occ.event.training_type == TrainingType.OPEN_MAT


async def record_after_check_in(
    db: AsyncSession, athlete_id: uuid.UUID, checked_in_at: datetime
) -> UserMilestone | None:
    """Grava os marcos alcançados e ainda não registrados; devolve o maior novo.

    Chamar depois do flush do check-in e antes do commit, na mesma transação.
    ON CONFLICT DO NOTHING na restrição única: se dois check-ins correrem juntos,
    só um deles grava (e anuncia) o marco.
    """
    count, first_at = (
        await db.execute(
            select(func.count(), func.min(Attendance.checked_in_at))
            .join(EventOccurrence, EventOccurrence.id == Attendance.occurrence_id)
            .join(Event, Event.id == EventOccurrence.event_id)
            .where(
                Attendance.athlete_id == athlete_id,
                Attendance.checked_in_at.is_not(None),
                Event.training_type == TrainingType.OPEN_MAT,
            )
        )
    ).one()
    if not count:
        return None
    days = days_between(first_at, checked_in_at)
    reached = [m for m in MILESTONES if m.threshold <= count]
    if not reached:
        return None
    stmt = (
        insert(UserMilestone)
        .values(
            [
                {
                    "user_id": athlete_id,
                    "milestone_code": m.code,
                    "checkin_count": count,
                    "days_since_first_checkin": days,
                    "unlocked_at": checked_in_at,
                }
                for m in reached
            ]
        )
        .on_conflict_do_nothing(index_elements=["user_id", "milestone_code"])
        .returning(UserMilestone.id, UserMilestone.milestone_code)
    )
    new = {code: id_ for id_, code in (await db.execute(stmt)).all()}
    if not new:
        return None
    best = max((BY_CODE[c] for c in new), key=lambda m: m.threshold)
    return await db.get(UserMilestone, new[best.code])


async def list_for_user(db: AsyncSession, user_id: uuid.UUID) -> list[UserMilestone]:
    return list(
        await db.scalars(
            select(UserMilestone)
            .where(UserMilestone.user_id == user_id)
            .order_by(UserMilestone.checkin_count, UserMilestone.unlocked_at)
        )
    )
