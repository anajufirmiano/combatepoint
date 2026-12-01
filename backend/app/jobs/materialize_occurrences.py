"""Uso: uv run python -m app.jobs.materialize_occurrences  (ex.: cron diário)"""

import asyncio

from app.jobs.scheduler import run_once

if __name__ == "__main__":
    print(asyncio.run(run_once()))
