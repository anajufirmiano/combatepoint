import asyncio
import os
from collections.abc import AsyncIterator
from datetime import date, timedelta

import asyncpg
import pytest
from alembic.config import Config
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from alembic import command
from app.db.session import get_db
from app.main import app

TEST_DB_URL = os.getenv(
    "TEST_DATABASE_URL",
    "postgresql+asyncpg://combatspot:combatspot@localhost:5432/combatspot_test",
)

# Catálogos (seeds da migração) são preservados entre os testes
TRUNCATE = (
    "TRUNCATE users, gyms, events, event_occurrences, attendances, media_assets, "
    "gallery_photos, notification_areas, notifications, content_reports RESTART IDENTITY CASCADE"
)


async def _recreate_database() -> None:
    dsn = TEST_DB_URL.replace("+asyncpg", "")
    base, name = dsn.rsplit("/", 1)
    conn = await asyncpg.connect(f"{base}/postgres")
    try:
        await conn.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')
        await conn.execute(f'CREATE DATABASE "{name}"')
    finally:
        await conn.close()


@pytest.fixture(scope="session", autouse=True)
def migrated_db():
    """Cria o banco de teste do zero e aplica as migrações (testa a migração também)."""
    asyncio.run(_recreate_database())
    cfg = Config("alembic.ini")
    cfg.attributes["database_url"] = TEST_DB_URL
    command.upgrade(cfg, "head")
    yield


@pytest.fixture(scope="session")
async def sessionmaker_(migrated_db):
    engine = create_async_engine(TEST_DB_URL, poolclass=NullPool)
    yield async_sessionmaker(engine, expire_on_commit=False)
    await engine.dispose()


@pytest.fixture(autouse=True)
async def clean_tables(sessionmaker_):
    async with sessionmaker_() as s:
        await s.execute(text(TRUNCATE))
        await s.commit()
    yield


@pytest.fixture(autouse=True)
def codes_in_responses(monkeypatch):
    """Os testes leem o código de 6 dígitos na resposta (sem SMTP, como em dev)."""
    from app.core.config import settings

    monkeypatch.setattr(settings, "password_reset_debug", True)


@pytest.fixture
async def db(sessionmaker_):
    async with sessionmaker_() as s:
        yield s


@pytest.fixture
async def client(sessionmaker_) -> AsyncIterator[AsyncClient]:
    async def _get_db():
        async with sessionmaker_() as s:
            yield s

    app.dependency_overrides[get_db] = _get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


# --- Helpers -----------------------------------------------------------------

COPACABANA = {"lat": -22.9711, "lng": -43.1822}
IPANEMA = {"lat": -22.9838, "lng": -43.2096}  # ~3 km de Copacabana
BARRA = {"lat": -23.0004, "lng": -43.3659}  # ~19 km
SAO_PAULO = {"lat": -23.5614, "lng": -46.6559}  # ~360 km


def next_weekday(weekday: int, weeks_ahead: int = 1) -> date:
    """Próxima data com o dia da semana (0=seg ... 5=sáb), pelo menos amanhã."""
    today = date.today()
    days = (weekday - today.weekday()) % 7 or 7
    return today + timedelta(days=days + 7 * (weeks_ahead - 1))


MANAUS = {"lat": -3.1190, "lng": -60.0217}  # longe de tudo: não interfere nas buscas


def signup_gym(name: str = "Academia do Cadastro", **overrides) -> dict:
    """Dados de academia exigidos no cadastro do perfil Academia / Organizador."""
    return {
        "name": name,
        "street": "Rua do Cadastro",
        "number": "1",
        "neighborhood": "Centro",
        "city": "Manaus",
        "state": "AM",
        "location": MANAUS,
        "modality_ids": [3],
        **overrides,
    }


async def register(client: AsyncClient, email: str, role: str, **extra) -> dict:
    payload = {"email": email, "password": "senha-forte-123", "role": role, "accept_terms": True}
    if role == "gym":
        payload["gym"] = signup_gym()
        payload["adult_declaration"] = True
    else:
        payload["full_name"] = "Pessoa Teste"
        payload["birth_date"] = "1995-05-20"
        payload["sex"] = "male"
        payload["modality"] = {"modality_id": 1, "rank_id": 1}
    payload.update(extra)
    r = await client.post("/api/v1/auth/register", json=payload)
    assert r.status_code == 201, r.text
    return await verify(client, r.json())


async def verify(client: AsyncClient, registered: dict) -> dict:
    """Confirma o e-mail com o código devolvido no cadastro e devolve a sessão."""
    assert registered["debug_code"], registered
    r = await client.post(
        "/api/v1/auth/verify-email",
        json={"email": registered["email"], "code": registered["debug_code"]},
    )
    assert r.status_code == 200, r.text
    return r.json()


def auth(tokens: dict) -> dict:
    return {"Authorization": f"Bearer {tokens['access_token']}"}


@pytest.fixture
async def athlete(client) -> dict:
    return await register(client, "atleta@example.com", "athlete")


@pytest.fixture
async def gym_owner(client) -> dict:
    return await register(client, "academia@example.com", "gym")


async def create_gym(
    client, owner, *, name="Academia Copacabana", location=None, modality_ids=None
):
    r = await client.post(
        "/api/v1/gyms",
        headers=auth(owner),
        json={
            "name": name,
            "street": "Rua Barata Ribeiro",
            "number": "100",
            "neighborhood": "Copacabana",
            "city": "Rio de Janeiro",
            "state": "rj",
            "location": location or COPACABANA,
            "modality_ids": modality_ids or [1, 5],
            "house_rules": "Proibido treinar sem protetor bucal.",
        },
    )
    assert r.status_code == 201, r.text
    return r.json()


async def create_event(client, owner, gym_id, **overrides):
    payload = {
        "title": "Open Mat de Jiu-Jitsu",
        "training_type": "open_mat",
        "modality_ids": [1],
        "start_date": next_weekday(5).isoformat(),
        "start_time": "15:00",
        "duration_minutes": 120,
        "publish": True,
    }
    payload.update(overrides)
    r = await client.post(f"/api/v1/gyms/{gym_id}/events", headers=auth(owner), json=payload)
    assert r.status_code == 201, r.text
    return r.json()


# --- Fase 2 --------------------------------------------------------------------

import uuid as _uuid  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.services.notifications.push import PushResult, set_push_sender  # noqa: E402
from app.services.storage import get_storage  # noqa: E402


@pytest.fixture(autouse=True)
def no_rate_limit():
    """Os testes fazem muitos logins seguidos do mesmo IP; o limite tem teste próprio."""
    from app.core import rate_limit

    settings.rate_limit_enabled = False
    rate_limit.reset()
    yield
    settings.rate_limit_enabled = False
    rate_limit.reset()


@pytest.fixture(scope="session", autouse=True)
def local_storage(tmp_path_factory):
    settings.storage_backend = "local"
    settings.local_storage_dir = str(tmp_path_factory.mktemp("uploads"))
    settings.public_base_url = "http://test"
    get_storage.cache_clear()
    yield


class FakePush:
    def __init__(self):
        self.sent = []
        self.dead_tokens: set[str] = set()

    async def send(self, messages):
        self.sent.extend(messages)
        return [
            PushResult(
                token=m.token,
                ok=m.token not in self.dead_tokens,
                device_not_registered=m.token in self.dead_tokens,
            )
            for m in messages
        ]


@pytest.fixture
def fake_push():
    fake = FakePush()
    set_push_sender(fake)
    yield fake


PROFILE = {
    "full_name": "Atleta Teste",
    "birth_date": "1995-05-20",
    "sex": "female",
    "city": "Rio de Janeiro",
    "approx_weight_kg": "77.0",
    "modalities": [{"modality_id": 1, "rank_id": 3}],
}


async def athlete_with_profile(client, email="atleta@example.com", name="Atleta Teste"):
    tokens = await register(client, email, "athlete")
    r = await client.put(
        "/api/v1/me/athlete-profile", headers=auth(tokens), json={**PROFILE, "full_name": name}
    )
    assert r.status_code == 200, r.text
    return tokens


async def start_now(db, occurrence_id, minutes_ago=5, duration=90):
    """Desloca a data para estar acontecendo agora (janela de check-in aberta)."""
    from datetime import UTC, datetime

    from sqlalchemy import update

    from app.models import EventOccurrence

    start = datetime.now(UTC) - timedelta(minutes=minutes_ago)
    await db.execute(
        update(EventOccurrence)
        .where(EventOccurrence.id == _uuid.UUID(str(occurrence_id)))
        .values(starts_at=start, ends_at=start + timedelta(minutes=duration))
    )
    await db.commit()


async def upload_image(client, tokens, purpose="gallery", data=b"\xff\xd8fakejpeg"):
    r = await client.post(
        "/api/v1/uploads",
        headers=auth(tokens),
        json={"purpose": purpose, "content_type": "image/jpeg", "size_bytes": len(data)},
    )
    assert r.status_code == 201, r.text
    ticket = r.json()
    url = ticket["upload_url"].replace("http://test", "")
    r = await client.put(url, content=data, headers=ticket["headers"])
    assert r.status_code == 204, r.text
    r = await client.post(
        f"/api/v1/uploads/{ticket['media_id']}/complete",
        headers=auth(tokens),
        json={"width": 1080, "height": 1350},
    )
    assert r.status_code == 200, r.text
    return r.json()
