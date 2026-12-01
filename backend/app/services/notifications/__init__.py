"""Notificações: gravação na caixa de entrada + fila de push.

As funções `notify_*` só inserem linhas na mesma transação de quem chama. O envio de
push acontece depois, no job `dispatch_pending`, para a requisição do app não esperar.
"""

import uuid
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import SmallInteger, any_, cast, delete, func, or_, select, update
from sqlalchemy.dialects import postgresql
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import (
    Attendance,
    Event,
    EventOccurrence,
    FavoriteGym,
    Notification,
    NotificationArea,
    PushDevice,
)
from app.models.enums import (
    AttendanceStatus,
    EventStatus,
    NotificationType,
    OccurrenceStatus,
)
from app.services.blocks import blocked_user_ids
from app.services.notifications.push import PushMessage, get_push_sender

WEEKDAYS_PT = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"]


def when_pt(dt: datetime, tz: str) -> str:
    local = dt.astimezone(ZoneInfo(tz))
    return f"{WEEKDAYS_PT[local.weekday()]} {local:%d/%m} às {local:%Hh%M}"


async def notify(
    db: AsyncSession,
    user_ids: Iterable[uuid.UUID],
    type_: NotificationType,
    title: str,
    body: str | None = None,
    data: dict | None = None,
) -> int:
    ids = list(dict.fromkeys(user_ids))
    if not ids:
        return 0
    payload = {k: str(v) for k, v in (data or {}).items()}
    db.add_all(
        Notification(user_id=uid, type=type_, title=title, body=body, data=payload) for uid in ids
    )
    await db.flush()
    return len(ids)


async def attendee_user_ids(
    db: AsyncSession,
    occurrence_ids: Iterable[uuid.UUID],
    statuses: Iterable[AttendanceStatus] = (AttendanceStatus.PENDING, AttendanceStatus.CONFIRMED),
    only_checked_in: bool = False,
) -> list[uuid.UUID]:
    stmt = select(Attendance.athlete_id).where(
        Attendance.occurrence_id.in_(list(occurrence_ids)), Attendance.status.in_(list(statuses))
    )
    if only_checked_in:
        stmt = stmt.where(Attendance.checked_in_at.is_not(None))
    return list(await db.scalars(stmt))


async def notify_new_event(db: AsyncSession, event: Event) -> int:
    """Treino publicado: avisa quem tem área de alerta no local e quem favoritou a academia."""
    modality_ids = [m.id for m in event.modalities]
    area_users = select(NotificationArea.user_id).where(
        NotificationArea.is_active,
        func.ST_Intersects(NotificationArea.coverage, event.location),
        or_(
            func.cardinality(NotificationArea.modality_ids) == 0,
            NotificationArea.modality_ids.op("&&")(
                cast(modality_ids, postgresql.ARRAY(SmallInteger))
            ),
        ),
        or_(
            func.cardinality(NotificationArea.training_types) == 0,
            cast(event.training_type.value, NotificationArea.training_types.type.item_type)
            == any_(NotificationArea.training_types),
        ),
    )
    fav_users = select(FavoriteGym.athlete_id).where(FavoriteGym.gym_id == event.gym_id)
    owner_id = event.gym.owner_user_id
    blocked = await blocked_user_ids(db, owner_id)
    recipients = {
        uid
        for uid in [*await db.scalars(area_users), *await db.scalars(fav_users)]
        if uid != owner_id and uid not in blocked
    }
    if not recipients:
        return 0
    next_occ = await db.scalar(
        select(EventOccurrence)
        .where(
            EventOccurrence.event_id == event.id,
            EventOccurrence.status == OccurrenceStatus.SCHEDULED,
            EventOccurrence.starts_at >= datetime.now(UTC),
        )
        .order_by(EventOccurrence.starts_at)
        .limit(1)
    )
    body = event.gym.name
    data = {"event_id": event.id}
    if next_occ is not None:
        body = f"{event.gym.name} • {when_pt(next_occ.starts_at, event.timezone)}"
        data["occurrence_id"] = next_occ.id
    return await notify(
        db,
        recipients,
        NotificationType.NEW_EVENT_NEARBY,
        f"Treino novo: {event.title}",
        body,
        data,
    )


async def send_reminders(db: AsyncSession, now: datetime | None = None) -> int:
    """Lembrete para confirmados de treinos que começam nas próximas N horas."""
    now = now or datetime.now(UTC)
    horizon = now + timedelta(hours=settings.reminder_hours_before)
    occs = list(
        await db.scalars(
            select(EventOccurrence)
            .join(EventOccurrence.event)
            .where(
                EventOccurrence.status == OccurrenceStatus.SCHEDULED,
                Event.status == EventStatus.PUBLISHED,
                EventOccurrence.reminder_sent_at.is_(None),
                EventOccurrence.starts_at > now,
                EventOccurrence.starts_at <= horizon,
            )
            .with_for_update(of=EventOccurrence, skip_locked=True)
        )
    )
    total = 0
    for occ in occs:
        users = await attendee_user_ids(db, [occ.id], [AttendanceStatus.CONFIRMED])
        total += await notify(
            db,
            users,
            NotificationType.EVENT_REMINDER,
            f"Daqui a pouco: {occ.event.title}",
            f"{occ.event.gym.name} • {when_pt(occ.starts_at, occ.event.timezone)}. "
            "Não esqueça o equipamento!",
            {"occurrence_id": occ.id, "event_id": occ.event_id},
        )
        occ.reminder_sent_at = now
    await db.commit()
    return total


async def dispatch_pending(db: AsyncSession, batch: int = 500) -> int:
    """Envia por push as notificações ainda não enviadas (das últimas 24 h)."""
    cutoff = datetime.now(UTC) - timedelta(days=1)
    pending = list(
        await db.scalars(
            select(Notification)
            .where(Notification.pushed_at.is_(None), Notification.created_at >= cutoff)
            .order_by(Notification.created_at)
            .limit(batch)
            .with_for_update(skip_locked=True)
        )
    )
    if not pending:
        return 0
    user_ids = {n.user_id for n in pending}
    devices = await db.execute(
        select(PushDevice.user_id, PushDevice.expo_push_token).where(
            PushDevice.user_id.in_(user_ids)
        )
    )
    tokens: dict[uuid.UUID, list[str]] = {}
    for uid, token in devices.all():
        tokens.setdefault(uid, []).append(token)

    messages = [
        PushMessage(
            token=token,
            title=n.title,
            body=n.body,
            data={**(n.data or {}), "notification_id": str(n.id), "type": n.type.value},
        )
        for n in pending
        for token in tokens.get(n.user_id, [])
    ]
    sent = 0
    if messages:
        results = await get_push_sender().send(messages)
        dead = [r.token for r in results if r.device_not_registered]
        if dead:
            await db.execute(delete(PushDevice).where(PushDevice.expo_push_token.in_(dead)))
        sent = sum(1 for r in results if r.ok)
    now = datetime.now(UTC)
    await db.execute(
        update(Notification)
        .where(Notification.id.in_([n.id for n in pending]))
        .values(pushed_at=now)
    )
    await db.commit()
    return sent
