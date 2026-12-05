import asyncio
import contextlib
import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import text

from app.api import legal
from app.api.v1.router import api_router
from app.core.config import settings
from app.core.deps import DB
from app.core.logging import setup_logging
from app.jobs.scheduler import loop_forever
from app.services.storage import get_storage
from app.services.storage.local import LocalStorage

setup_logging()
log = logging.getLogger("combatspot.api")
for warning in settings.config_warnings:
    log.warning(warning)

if settings.sentry_dsn:
    import sentry_sdk

    try:
        # O SDK 3.x não envia IP, cookies nem corpo de requisição por padrão (sem PII)
        sentry_sdk.init(
            dsn=settings.sentry_dsn,
            environment=settings.environment,
            traces_sample_rate=settings.sentry_traces_sample_rate,
        )
    except Exception:  # noqa: BLE001 — monitoramento nunca derruba a API
        log.exception("Sentry não inicializado")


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
    # Em produção a documentação interativa fica fechada (o app usa o openapi.json do repo)
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)
app.include_router(api_router)
app.include_router(legal.router)

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
}


@app.middleware("http")
async def request_context(request: Request, call_next):
    """Cabeçalhos de segurança, id da requisição e log de erro inesperado (sem dados pessoais)."""
    request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:16]
    try:
        response = await call_next(request)
    except Exception:
        log.exception(
            "erro não tratado request_id=%s %s %s", request_id, request.method, request.url.path
        )
        response = JSONResponse(
            {"detail": "Erro interno. Tente de novo em instantes.", "request_id": request_id},
            status_code=500,
        )
    for k, v in SECURITY_HEADERS.items():
        response.headers.setdefault(k, v)
    response.headers["X-Request-ID"] = request_id
    return response


@app.middleware("http")
async def slow_request_log(request: Request, call_next):
    """Observabilidade: registra como warning toda requisição acima de SLOW_REQUEST_MS
    (2 s por padrão), com método, rota e tempo em ms. Usa o molde da rota
    (/api/v1/occurrences/{occurrence_id}) para não gravar ids nem query string."""
    started = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - started) * 1000
    if elapsed_ms > settings.slow_request_ms:
        route = request.scope.get("route")
        path = getattr(route, "path", None) or request.url.path
        log.warning(
            "requisição lenta: %s %s %.0f ms (status %s)",
            request.method,
            path,
            elapsed_ms,
            response.status_code,
        )
    return response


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
async def health(db: DB):
    """Usado pelo healthcheck do Docker e pelo monitor externo: confere o banco também."""
    try:
        await asyncio.wait_for(db.execute(text("SELECT 1")), timeout=3)
    except Exception:  # noqa: BLE001
        log.exception("health: banco indisponível")
        return JSONResponse({"status": "degraded", "database": "down"}, status_code=503)
    return {"status": "ok", "database": "ok"}
