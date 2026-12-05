import uuid
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select, update

from app.models import EventOccurrence, Gym, User
from app.schemas.gym import normalize_instagram
from tests.conftest import (
    COPACABANA,
    IPANEMA,
    SAO_PAULO,
    auth,
    create_event,
    create_gym,
    register,
    signup_gym,
)

REGISTER = "/api/v1/auth/register"
DIRECTORY = "/api/v1/gyms/directory"
SP = ZoneInfo("America/Sao_Paulo")


# --- Cadastro por perfil -------------------------------------------------------


async def test_gym_signup_creates_gym_with_address_and_instagram(client, db):
    r = await client.post(
        REGISTER,
        json={
            "email": "leao@example.com",
            "password": "senha-forte-123",
            "accept_terms": True,
            "adult_declaration": True,
            "role": "gym",
            "gym": signup_gym(
                "  Leão   BJJ ",
                neighborhood="Manilha",
                city="Itaboraí",
                state="rj",
                location={"lat": -22.7447, "lng": -42.8592},
                modality_ids=[1, 2],
                instagram="https://www.instagram.com/leao.bjj/?hl=pt",
            ),
        },
    )
    assert r.status_code == 201, r.text
    user = r.json()["user"]
    assert user["full_name"] == "Leão BJJ"  # nome da academia vira o nome da conta
    assert user["profile_completed"] is True
    gym = await db.scalar(select(Gym).where(Gym.owner_user_id == uuid.UUID(user["id"])))
    assert gym.neighborhood == "Manilha" and gym.state == "RJ"
    assert gym.instagram == "leao.bjj"
    assert [m.id for m in gym.modalities] == [1, 2]


async def test_gym_signup_requires_gym_data_and_rolls_back(client, db):
    base = {
        "email": "x@example.com",
        "password": "senha-forte-123",
        "role": "gym",
        "accept_terms": True,
        "adult_declaration": True,
    }
    assert (await client.post(REGISTER, json=base)).status_code == 422
    # modalidade inexistente: nem a conta nem a academia ficam gravadas
    r = await client.post(REGISTER, json={**base, "gym": signup_gym(modality_ids=[999])})
    assert r.status_code in (404, 422)
    assert await db.scalar(select(User).where(User.email == "x@example.com")) is None
    r = await client.post(REGISTER, json={**base, "gym": signup_gym(instagram="nome com espaço")})
    assert r.status_code == 422


async def test_athlete_signup_with_home_gym_by_id_or_name(client, gym_owner):
    gym = await create_gym(client, gym_owner, name="Copa Fight")
    a = await register(client, "a1@example.com", "athlete", home_gym_id=gym["id"])
    assert a["user"]["home_gym_id"] == gym["id"]
    assert a["user"]["home_gym_name"] == "Copa Fight"

    b = await register(client, "a2@example.com", "athlete", home_gym_name="  Equipe   do Bairro ")
    assert b["user"]["home_gym_id"] is None
    assert b["user"]["home_gym_name"] == "Equipe do Bairro"

    r = await client.post(
        REGISTER,
        json={
            "full_name": "Fulano",
            "email": "a3@example.com",
            "password": "senha-forte-123",
            "accept_terms": True,
            "role": "athlete",
            "home_gym_id": str(uuid.uuid4()),
        },
    )
    assert r.status_code == 422


async def test_athlete_changes_home_gym(client, gym_owner):
    gym = await create_gym(client, gym_owner, name="Copa Fight")
    a = await register(client, "a1@example.com", "athlete")
    assert a["user"]["home_gym_name"] is None
    r = await client.put("/api/v1/me/home-gym", headers=auth(a), json={"home_gym_id": gym["id"]})
    assert r.status_code == 200 and r.json()["home_gym_name"] == "Copa Fight"
    r = await client.put("/api/v1/me/home-gym", headers=auth(a), json={"home_gym_name": "Outra"})
    assert r.json()["home_gym_id"] is None and r.json()["home_gym_name"] == "Outra"
    me = (await client.get("/api/v1/me", headers=auth(a))).json()
    assert me["home_gym_name"] == "Outra"
    r = await client.put("/api/v1/me/home-gym", headers=auth(gym_owner), json={})
    assert r.status_code == 403


def test_normalize_instagram():
    assert normalize_instagram("@Leao_BJJ") == "Leao_BJJ"
    assert normalize_instagram("instagram.com/copa.fight/") == "copa.fight"
    assert normalize_instagram("  ") is None
    assert normalize_instagram(None) is None


# --- Busca pública do cadastro ---------------------------------------------------


async def test_lookup_is_public_and_ignores_accents(client, gym_owner):
    await create_gym(client, gym_owner, name="Academia Niterói Fight")
    await create_gym(client, gym_owner, name="Copa Fight")
    r = await client.get("/api/v1/gyms/lookup", params={"q": "niteroi"})
    assert r.status_code == 200
    assert [g["name"] for g in r.json()] == ["Academia Niterói Fight"]
    assert set(r.json()[0]) == {"id", "name", "neighborhood", "city", "state"}
    assert (await client.get("/api/v1/gyms/lookup", params={"q": "a"})).status_code == 422


# --- Diretório -------------------------------------------------------------------


async def _gym_at(client, owner, name, neighborhood, city, location, instagram=None):
    r = await client.post(
        "/api/v1/gyms",
        headers=auth(owner),
        json={
            "name": name,
            "neighborhood": neighborhood,
            "city": city,
            "state": "RJ",
            "location": location,
            "modality_ids": [1, 5],
            "instagram": instagram,
        },
    )
    assert r.status_code == 201, r.text
    return r.json()


async def test_directory_search_by_name_neighborhood_or_city(client, gym_owner, athlete):
    await _gym_at(client, gym_owner, "Leão BJJ", "Manilha", "Itaboraí", IPANEMA, "@leao")
    await _gym_at(client, gym_owner, "Team Icaraí", "Icaraí", "Niterói", COPACABANA)
    await _gym_at(client, gym_owner, "Paulista Boxe", "Bela Vista", "São Paulo", SAO_PAULO)

    async def names(**params):
        r = await client.get(DIRECTORY, headers=auth(athlete), params=params)
        assert r.status_code == 200, r.text
        return [g["name"] for g in r.json()]

    assert await names(q="manilha") == ["Leão BJJ"]
    assert await names(q="itaborai") == ["Leão BJJ"]
    assert await names(q="NITERÓI") == ["Team Icaraí"]
    assert await names(q="leao manilha") == ["Leão BJJ"]
    assert await names(q="boxe niteroi") == []

    r = await client.get(DIRECTORY, headers=auth(athlete), params={"q": "manilha"})
    item = r.json()[0]
    assert item["instagram"] == "leao"
    assert item["city"] == "Itaboraí" and item["state"] == "RJ"
    assert [m["id"] for m in item["modalities"]] == [1, 5]


async def test_directory_sorts_by_distance_or_name(client, gym_owner, athlete):
    await _gym_at(client, gym_owner, "Bravo Ipanema", "Ipanema", "Rio de Janeiro", IPANEMA)
    await _gym_at(client, gym_owner, "Charlie Copa", "Copacabana", "Rio de Janeiro", COPACABANA)
    await _gym_at(client, gym_owner, "Alfa Paulista", "Bela Vista", "São Paulo", SAO_PAULO)
    near_copa = {"lat": COPACABANA["lat"], "lng": COPACABANA["lng"]}
    r = await client.get(DIRECTORY, headers=auth(athlete), params=near_copa)
    body = r.json()
    # a academia do cadastro (Manaus) fica por último
    assert [g["name"] for g in body][:3] == ["Charlie Copa", "Bravo Ipanema", "Alfa Paulista"]
    assert body[0]["distance_m"] < 50 < body[1]["distance_m"]
    r = await client.get(DIRECTORY, headers=auth(athlete), params={**near_copa, "sort": "name"})
    assert [g["name"] for g in r.json()][:3] == [
        "Academia do Cadastro",
        "Alfa Paulista",
        "Bravo Ipanema",
    ]
    r = await client.get(DIRECTORY, headers=auth(athlete), params={"sort": "distance"})
    assert all(g["distance_m"] is None for g in r.json())


async def test_directory_open_mat_today_and_next_training(client, gym_owner, athlete, db):
    copa = await _gym_at(client, gym_owner, "Copa Fight", "Copacabana", "Rio", COPACABANA)
    ipa = await _gym_at(client, gym_owner, "Ipa Fight", "Ipanema", "Rio", IPANEMA)
    event = await create_event(client, gym_owner, copa["id"])
    await create_event(client, gym_owner, ipa["id"])
    occ_id = await db.scalar(
        select(EventOccurrence.id).where(EventOccurrence.event_id == uuid.UUID(event["id"]))
    )
    now = datetime.now(UTC)
    day_start = datetime.now(SP).replace(hour=0, minute=0, second=0, microsecond=0)
    start = max(now - timedelta(minutes=10), day_start.astimezone(UTC))
    await db.execute(
        update(EventOccurrence)
        .where(EventOccurrence.id == occ_id)
        .values(starts_at=start, ends_at=now + timedelta(hours=1))
    )
    await db.commit()

    r = await client.get(DIRECTORY, headers=auth(athlete), params={"q": "fight", "sort": "name"})
    by_name = {g["name"]: g for g in r.json()}
    assert by_name["Copa Fight"]["open_mat_today"] is True
    assert by_name["Ipa Fight"]["open_mat_today"] is False
    assert by_name["Ipa Fight"]["next_occurrence_at"] is not None

    r = await client.get(DIRECTORY, headers=auth(athlete), params={"tz": "Lua/Base"})
    assert r.status_code == 422


async def test_directory_favorites_filter(client, gym_owner):
    from tests.conftest import athlete_with_profile

    a = await athlete_with_profile(client)
    copa = await _gym_at(client, gym_owner, "Copa Fight", "Copacabana", "Rio", COPACABANA)
    await _gym_at(client, gym_owner, "Ipa Fight", "Ipanema", "Rio", IPANEMA)
    r = await client.put(f"/api/v1/gyms/{copa['id']}/favorite", headers=auth(a))
    assert r.status_code in (200, 201, 204), r.text
    r = await client.get(DIRECTORY, headers=auth(a), params={"favorites": True})
    assert [g["name"] for g in r.json()] == ["Copa Fight"]
