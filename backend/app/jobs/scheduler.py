"""Agendador simples em processo (v1). Em produção pode virar cron/worker dedicado."""

import asyncio
import logging

from app.db.session import SessionLocal
from app.services import events, notifications, retention

log = logging.getLogger("combatspot.jobs")
SLOW_INTERVAL = 6 * 60 * 60  # materializar datas e encerrar treinos passados
FAST_INTERVAL = 60  # lembretes e envio de push
DAILY_INTERVAL = 24 * 60 * 60  # apagar dados com prazo de guarda vencido (LGPD)


async def run_once() -> dict[str, int]:
    async with SessionLocal() as db:
        created = await events.materialize_all(db)
        finished = await events.finish_past_occurrences(db)
    log.info("jobs: %s ocorrências criadas, %s encerradas", created, finished)
    return {"created": created, "finished": finished}


async def run_notifications_once() -> dict[str, int]:
    async with SessionLocal() as db:
        reminders = await notifications.send_reminders(db)
        pushed = await notifications.dispatch_pending(db)
    return {"reminders": reminders, "pushed": pushed}


async def run_retention_once() -> dict[str, int]:
    async with SessionLocal() as db:
        return await retention.purge_expired(db)


async def _loop(job, interval: int, name: str) -> None:
    while True:
        try:
            await job()
        except Exception:  # noqa: BLE001
            log.exception("falha no job %s", name)
        await asyncio.sleep(interval)


async def loop_forever() -> None:
    await asyncio.gather(
        _loop(run_once, SLOW_INTERVAL, "ocorrências"),
        _loop(run_notifications_once, FAST_INTERVAL, "notificações"),
        _loop(run_retention_once, DAILY_INTERVAL, "retenção"),
    )
