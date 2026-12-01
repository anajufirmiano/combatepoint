"""Agendador simples em processo (v1). Em produção pode virar cron/worker dedicado."""

import asyncio
import logging

from app.db.session import SessionLocal
from app.services import events

log = logging.getLogger("combatspot.jobs")
INTERVAL_SECONDS = 6 * 60 * 60


async def run_once() -> dict[str, int]:
    async with SessionLocal() as db:
        created = await events.materialize_all(db)
        finished = await events.finish_past_occurrences(db)
    log.info("jobs: %s ocorrências criadas, %s encerradas", created, finished)
    return {"created": created, "finished": finished}


async def loop_forever() -> None:
    while True:
        try:
            await run_once()
        except Exception:  # noqa: BLE001
            log.exception("falha no job de ocorrências")
        await asyncio.sleep(INTERVAL_SECONDS)
