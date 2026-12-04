from tests.conftest import auth, register


async def test_register_login_me(client):
    tokens = await register(client, "Ana@Example.com", "athlete")
    assert tokens["user"]["role"] == "athlete"
    # atleta: o perfil nasce no cadastro (nascimento, sexo e graduação)
    assert tokens["user"]["profile_completed"] is True

    # e-mail é case-insensitive (citext)
    r = await client.post(
        "/api/v1/auth/login", json={"email": "ana@example.com", "password": "senha-forte-123"}
    )
    assert r.status_code == 200
    me = await client.get("/api/v1/me", headers=auth(r.json()))
    assert me.status_code == 200 and me.json()["email"].lower() == "ana@example.com"


async def test_duplicate_email_and_wrong_password(client):
    await register(client, "x@example.com", "gym")
    r = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Outra Pessoa",
            "email": "X@example.com",
            "password": "outra-senha-1",
            "accept_terms": True,
            "role": "athlete",
            "birth_date": "1990-01-01",
            "sex": "female",
            "modality": {"modality_id": 1, "rank_id": 1},
        },
    )
    assert r.status_code == 409
    r = await client.post(
        "/api/v1/auth/login", json={"email": "x@example.com", "password": "errada!!"}
    )
    assert r.status_code == 401


async def test_requires_token(client):
    assert (await client.get("/api/v1/me")).status_code == 401
    bad = {"Authorization": "Bearer abc"}
    assert (await client.get("/api/v1/me", headers=bad)).status_code == 401


async def test_refresh_rotation_and_reuse_detection(client):
    tokens = await register(client, "r@example.com", "athlete")
    first = tokens["refresh_token"]

    r = await client.post("/api/v1/auth/refresh", json={"refresh_token": first})
    assert r.status_code == 200
    second = r.json()["refresh_token"]
    assert second != first

    # reusar o token antigo invalida todas as sessões
    assert (
        await client.post("/api/v1/auth/refresh", json={"refresh_token": first})
    ).status_code == 401
    assert (
        await client.post("/api/v1/auth/refresh", json={"refresh_token": second})
    ).status_code == 401


async def test_logout_revokes_refresh(client):
    tokens = await register(client, "l@example.com", "athlete")
    r = await client.post("/api/v1/auth/logout", json={"refresh_token": tokens["refresh_token"]})
    assert r.status_code == 204
    r = await client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert r.status_code == 401
