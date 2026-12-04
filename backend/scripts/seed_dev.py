"""Popula o banco de desenvolvimento com academias e treinos no Rio de Janeiro.

Uso: uv run python -m scripts.seed_dev
     docker compose exec api uv run python scripts/seed_dev.py
Login de todas as contas criadas: senha 'combatspot123'.
"""

import sys
from pathlib import Path

# Permite rodar como arquivo (python scripts/x.py) além de módulo (python -m scripts.x):
# a raiz do backend (/app no container) precisa estar no sys.path para "import app".
_BACKEND_ROOT = str(Path(__file__).resolve().parent.parent)
if _BACKEND_ROOT not in sys.path:
    sys.path.insert(0, _BACKEND_ROOT)

import asyncio
from datetime import date, time, timedelta

from sqlalchemy import select

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import User
from app.models.enums import Sex, UserRole
from app.schemas.athlete import AthleteModalityIn, AthleteProfileIn
from app.schemas.common import LatLng
from app.schemas.event import EquipmentIn, EventCreate, Recurrence
from app.schemas.gym import GymCreate
from app.services import athletes, events, gyms

PASSWORD = "combatspot123"


def next_weekday(weekday: int) -> date:
    today = date.today()
    return today + timedelta(days=(weekday - today.weekday()) % 7 or 7)


GYMS = [
    {
        "email": "copa@combatspot.dev",
        "gym": GymCreate(
            name="Copa Fight Team",
            street="Rua Barata Ribeiro",
            number="370",
            neighborhood="Copacabana",
            city="Rio de Janeiro",
            state="RJ",
            location=LatLng(lat=-22.9688, lng=-43.1866),
            modality_ids=[1, 5, 8],
            instagram="@copafight",
            house_rules="Unhas cortadas, kimono limpo, protetor bucal.",
        ),
        "events": [
            dict(
                title="Open Mat de Jiu-Jitsu",
                training_type="open_mat",
                modality_ids=[1],
                start_date=next_weekday(5),
                start_time=time(15),
                duration_minutes=120,
                recurrence=Recurrence(by_weekday=["SA"]),
            ),
            dict(
                title="Sparring Aberto de Muay Thai",
                training_type="open_sparring",
                modality_ids=[5],
                level="intermediate",
                access_mode="approval_required",
                price_type="day_use",
                price_cents=4000,
                equipment=[EquipmentIn(equipment_id=i) for i in (2, 5, 6, 8)],
                start_date=next_weekday(2),
                start_time=time(19, 30),
                duration_minutes=90,
                recurrence=Recurrence(by_weekday=["WE"]),
            ),
        ],
    },
    {
        "email": "tijuca@combatspot.dev",
        "gym": GymCreate(
            name="Tijuca Luta Livre",
            street="Rua Conde de Bonfim",
            number="500",
            neighborhood="Tijuca",
            city="Rio de Janeiro",
            state="RJ",
            location=LatLng(lat=-22.9253, lng=-43.2361),
            modality_ids=[2, 4],
        ),
        "events": [
            dict(
                title="Interclubes de Luta Livre",
                training_type="randori_interclub",
                modality_ids=[2, 4],
                level="advanced",
                start_date=next_weekday(6),
                start_time=time(10),
                duration_minutes=150,
                recurrence=Recurrence(by_weekday=["SU"], interval=2),
            ),
        ],
    },
    {
        "email": "barra@combatspot.dev",
        "gym": GymCreate(
            name="Barra Boxe & Judô",
            street="Av. das Américas",
            number="3000",
            neighborhood="Barra da Tijuca",
            city="Rio de Janeiro",
            state="RJ",
            location=LatLng(lat=-23.0003, lng=-43.3536),
            modality_ids=[3, 6, 7],
        ),
        "events": [
            dict(
                title="Randori de Judô",
                training_type="randori_interclub",
                modality_ids=[3],
                start_date=next_weekday(5),
                start_time=time(9),
                duration_minutes=120,
                equipment=[EquipmentIn(equipment_id=10)],
                recurrence=Recurrence(by_weekday=["SA"]),
            ),
            dict(
                title="Sparring de Boxe",
                training_type="open_sparring",
                modality_ids=[6],
                start_date=date.today() + timedelta(days=1),
                start_time=time(18),
                duration_minutes=90,
                equipment=[EquipmentIn(equipment_id=i) for i in (1, 6, 7)],
            ),
        ],
    },
]


async def main() -> None:
    async with SessionLocal() as db:
        if await db.scalar(select(User).where(User.email == GYMS[0]["email"])):
            print("Seed já aplicado.")
            return
        for spec in GYMS:
            owner = User(
                email=spec["email"],
                password_hash=hash_password(PASSWORD),
                role=UserRole.GYM,
                email_verified=True,
            )
            db.add(owner)
            await db.commit()
            gym = await gyms.create_gym(db, owner, spec["gym"])
            for ev in spec["events"]:
                await events.create_event(db, gym, owner, EventCreate(**ev, publish=True))
            print(f"✓ {gym.name}")

        athlete = User(
            email="atleta@combatspot.dev",
            full_name="Atleta Demo",
            password_hash=hash_password(PASSWORD),
            role=UserRole.ATHLETE,
            email_verified=True,
        )
        db.add(athlete)
        await db.commit()
        await athletes.upsert_profile(
            db,
            athlete,
            AthleteProfileIn(
                full_name="Atleta Demo",
                birth_date=date(1995, 5, 20),
                sex=Sex.MALE,
                city="Rio de Janeiro",
                neighborhood="Botafogo",
                home_location=LatLng(lat=-22.9519, lng=-43.1840),
                approx_weight_kg=77,
                modalities=[
                    AthleteModalityIn(modality_id=1, rank_id=3),
                    AthleteModalityIn(modality_id=5, rank_id=35),  # Muay Thai: prajied Vermelha
                ],
            ),
        )
        print("✓ atleta@combatspot.dev")


if __name__ == "__main__":
    asyncio.run(main())
