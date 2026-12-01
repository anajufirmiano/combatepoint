from tests.conftest import (
    COPACABANA,
    athlete_with_profile,
    auth,
    create_event,
    create_gym,
    start_now,
    upload_image,
)


async def _checked_in_athlete(client, gym_owner, db, email="foto@example.com"):
    athlete = await athlete_with_profile(client, email, name="Foto Atleta")
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"])
    occ_id = ev["upcoming_occurrences"][0]["id"]
    await client.post(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(athlete), json={})
    await start_now(db, occ_id)
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/check-in",
        headers=auth(athlete),
        json={"method": "gps", "location": COPACABANA},
    )
    assert r.status_code == 200
    return athlete, gym, occ_id


async def test_upload_flow_and_served_file(client, gym_owner):
    athlete = await athlete_with_profile(client)
    media = await upload_image(client, athlete, purpose="avatar", data=b"\xff\xd8avatar")
    assert media["url"].startswith("http://test/media/avatar/")
    served = await client.get(media["url"].replace("http://test", ""))
    assert served.status_code == 200 and served.content == b"\xff\xd8avatar"

    # avatar no perfil
    from tests.conftest import PROFILE

    r = await client.put(
        "/api/v1/me/athlete-profile",
        headers=auth(athlete),
        json={**PROFILE, "avatar_id": media["id"]},
    )
    assert r.json()["avatar_url"] == media["url"]
    # o próprio atleta recebe o avatar_id para mantê-lo ao editar o perfil
    me = (await client.get("/api/v1/me/athlete-profile", headers=auth(athlete))).json()
    assert me["avatar_id"] == media["id"]

    # academia não pode usar avatar de atleta como logo, mas pode usar o próprio logo
    gym = await create_gym(client, gym_owner)
    r = await client.patch(
        f"/api/v1/gyms/{gym['id']}", headers=auth(gym_owner), json={"logo_id": media["id"]}
    )
    assert r.status_code == 422
    logo = await upload_image(client, gym_owner, purpose="gym_logo")
    r = await client.patch(
        f"/api/v1/gyms/{gym['id']}", headers=auth(gym_owner), json={"logo_id": logo["id"]}
    )
    assert r.json()["logo_url"] == logo["url"]


async def test_upload_validation(client):
    athlete = await athlete_with_profile(client)
    r = await client.post(
        "/api/v1/uploads",
        headers=auth(athlete),
        json={"purpose": "gallery", "content_type": "image/gif", "size_bytes": 10},
    )
    assert r.status_code == 422
    r = await client.post(
        "/api/v1/uploads",
        headers=auth(athlete),
        json={"purpose": "gallery", "content_type": "image/jpeg", "size_bytes": 50 * 1024 * 1024},
    )
    assert r.status_code == 422
    r = await client.post(
        "/api/v1/uploads",
        headers=auth(athlete),
        json={"purpose": "gym_logo", "content_type": "image/png", "size_bytes": 10},
    )
    assert r.status_code == 403
    # confirmar sem ter enviado
    r = await client.post(
        "/api/v1/uploads",
        headers=auth(athlete),
        json={"purpose": "gallery", "content_type": "image/png", "size_bytes": 10},
    )
    mid = r.json()["media_id"]
    r = await client.post(f"/api/v1/uploads/{mid}/complete", headers=auth(athlete), json={})
    assert r.status_code == 409
    # token de upload adulterado
    r = await client.put(f"/api/v1/uploads/{mid}/content?token=abc", content=b"x")
    assert r.status_code == 403


async def test_athlete_needs_check_in_to_post(client, gym_owner, db):
    athlete = await athlete_with_profile(client)
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"])
    occ_id = ev["upcoming_occurrences"][0]["id"]
    img = await upload_image(client, athlete)
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/photos",
        headers=auth(athlete),
        json={"media_ids": [img["id"]]},
    )
    assert r.status_code == 403


async def test_athlete_and_official_photos_feed(client, gym_owner, db, fake_push):
    athlete, gym, occ_id = await _checked_in_athlete(client, gym_owner, db)
    imgs = [await upload_image(client, athlete) for _ in range(3)]
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/photos",
        headers=auth(athlete),
        json={"media_ids": [i["id"] for i in imgs], "caption": "Open mat insano"},
    )
    assert r.status_code == 201, r.text
    assert {p["author"]["name"] for p in r.json()} == {"Foto Atleta"}
    assert r.json()[0]["kind"] == "athlete"

    # a mesma imagem não pode ser publicada duas vezes
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/photos",
        headers=auth(athlete),
        json={"media_ids": [imgs[0]["id"]]},
    )
    assert r.status_code == 409

    official = await upload_image(client, gym_owner)
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/photos",
        headers=auth(gym_owner),
        json={"media_ids": [official["id"]]},
    )
    assert r.json()[0]["kind"] == "official"
    assert r.json()[0]["author"]["name"] == gym["name"]

    # quem fez check-in recebe aviso de fotos oficiais
    inbox = (await client.get("/api/v1/me/notifications", headers=auth(athlete))).json()
    assert inbox["items"][0]["type"] == "new_official_photos"

    # feed com paginação por cursor
    page1 = (
        await client.get(f"/api/v1/occurrences/{occ_id}/photos?limit=3", headers=auth(athlete))
    ).json()
    assert len(page1["items"]) == 3 and page1["next_cursor"]
    page2 = (
        await client.get(
            f"/api/v1/occurrences/{occ_id}/photos?limit=3&cursor={page1['next_cursor']}",
            headers=auth(athlete),
        )
    ).json()
    assert len(page2["items"]) == 1 and page2["next_cursor"] is None
    all_ids = {p["id"] for p in page1["items"] + page2["items"]}
    assert len(all_ids) == 4

    gym_feed = (
        await client.get(f"/api/v1/gyms/{gym['id']}/photos?kind=official", headers=auth(athlete))
    ).json()
    assert len(gym_feed["items"]) == 1


async def test_photo_limit_per_athlete(client, gym_owner, db):
    from app.core.config import settings

    athlete, _, occ_id = await _checked_in_athlete(client, gym_owner, db)
    original = settings.max_photos_per_athlete_per_occurrence
    settings.max_photos_per_athlete_per_occurrence = 2
    try:
        imgs = [await upload_image(client, athlete) for _ in range(3)]
        r = await client.post(
            f"/api/v1/occurrences/{occ_id}/photos",
            headers=auth(athlete),
            json={"media_ids": [i["id"] for i in imgs]},
        )
        assert r.status_code == 422
    finally:
        settings.max_photos_per_athlete_per_occurrence = original


async def test_delete_and_hide_photos(client, gym_owner, db):
    athlete, gym, occ_id = await _checked_in_athlete(client, gym_owner, db)
    imgs = [await upload_image(client, athlete) for _ in range(2)]
    posted = (
        await client.post(
            f"/api/v1/occurrences/{occ_id}/photos",
            headers=auth(athlete),
            json={"media_ids": [i["id"] for i in imgs]},
        )
    ).json()
    other = await athlete_with_profile(client, "x@example.com")
    assert (
        await client.delete(f"/api/v1/photos/{posted[0]['id']}", headers=auth(other))
    ).status_code == 403
    assert (
        await client.delete(f"/api/v1/photos/{posted[0]['id']}", headers=auth(athlete))
    ).status_code == 204
    assert (
        await client.delete(f"/api/v1/photos/{posted[1]['id']}", headers=auth(gym_owner))
    ).status_code == 204
    feed = (await client.get(f"/api/v1/gyms/{gym['id']}/photos", headers=auth(other))).json()
    assert feed["items"] == []


async def test_gym_general_gallery(client, gym_owner, athlete):
    gym = await create_gym(client, gym_owner)
    img = await upload_image(client, gym_owner)
    r = await client.post(
        f"/api/v1/gyms/{gym['id']}/photos",
        headers=auth(gym_owner),
        json={"media_ids": [img["id"]], "caption": "Nosso tatame"},
    )
    assert r.status_code == 201 and r.json()[0]["occurrence_id"] is None
    r = await client.post(
        f"/api/v1/gyms/{gym['id']}/photos", headers=auth(athlete), json={"media_ids": [img["id"]]}
    )
    assert r.status_code == 403
