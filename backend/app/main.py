import asyncio
import contextlib
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse

from app.api.v1.router import api_router
from app.core.config import settings
from app.jobs.scheduler import loop_forever
from app.services.storage import get_storage
from app.services.storage.local import LocalStorage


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
    description="API do app mobile CombatePoint (treinos livres de luta).",
    lifespan=lifespan,
)
app.include_router(api_router)


@app.get("/media/{key:path}", include_in_schema=False)
async def local_media(key: str):
    """Em dev as imagens são servidas pela própria API; em produção vêm do S3/R2/CDN."""
    storage = get_storage()
    if not isinstance(storage, LocalStorage):
        raise HTTPException(404)
    try:
        path = storage.path(key)
    except ValueError:
        raise HTTPException(404) from None
    stored = await storage.head(key)
    if stored is None:
        raise HTTPException(404)
    return FileResponse(path, media_type=stored.content_type)


@app.get("/health", tags=["health"])
async def health() -> dict[str, str]:
    return {"status": "ok"}
