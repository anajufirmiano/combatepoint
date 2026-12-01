import asyncio
import contextlib
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.v1.router import api_router
from app.core.config import settings
from app.jobs.scheduler import loop_forever


@asynccontextmanager
async def lifespan(_: FastAPI):
    task = asyncio.create_task(loop_forever()) if settings.enable_scheduler else None
    yield
    if task:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description="API do app mobile CombatSpot (treinos livres de luta).",
    lifespan=lifespan,
)
app.include_router(api_router)


@app.get("/health", tags=["health"])
async def health() -> dict[str, str]:
    return {"status": "ok"}
