"""Cadastro do atleta com uma ou mais modalidades (`modalities`), cada uma com a sua graduação."""

from tests.conftest import auth, verify
from tests.test_graduacao_e_taxa import athlete_body, ranks, years_ago

REGISTER = "/api/v1/auth/register"


def multi_body(email: str, birth: str, modalities: list[dict]) -> dict:
    body = athlete_body(email, birth, {})
    body.pop("modality")
    return {**body, "modalities": modalities}


async def test_signup_with_several_modalities(client):
    bjj = await ranks(client, "bjj")
    mt = await ranks(client, "muay_thai")
    body = multi_body(
        "multi@example.com",
        years_ago(28),
        [
            {"modality_id": 1, "rank_id": bjj["Roxa"]["id"], "degree": 2},
            {"modality_id": 5, "rank_id": mt["Vermelha"]["id"]},
            {"modality_id": 4, "experience_months": 18},  # Wrestling não tem graduação
        ],
    )
    r = await client.post(REGISTER, json=body)
    assert r.status_code == 201, r.text
    session = await verify(client, r.json())
    profile = (await client.get("/api/v1/me/athlete-profile", headers=auth(session))).json()
    got = {m["modality"]["slug"]: m for m in profile["modalities"]}
    assert set(got) == {"bjj", "muay_thai", "wrestling"}
    assert (got["bjj"]["rank"]["name"], got["bjj"]["degree"]) == ("Roxa", 2)
    assert got["muay_thai"]["rank"]["name"] == "Vermelha"
    assert got["wrestling"]["rank"] is None and got["wrestling"]["experience_months"] == 18


async def test_legacy_single_modality_still_works(client):
    r = await client.post(
        REGISTER,
        json=athlete_body("antigo@example.com", years_ago(30), {"modality_id": 1, "rank_id": 1}),
    )
    assert r.status_code == 201, r.text
    session = await verify(client, r.json())
    profile = (await client.get("/api/v1/me/athlete-profile", headers=auth(session))).json()
    assert [m["modality"]["slug"] for m in profile["modalities"]] == ["bjj"]


async def test_modalities_validation(client):
    bjj = await ranks(client, "bjj")
    birth = years_ago(17)
    cases = [
        # lista vazia
        ([], 422, "pelo menos uma modalidade"),
        # modalidade repetida
        ([{"modality_id": 1, "rank_id": 1}, {"modality_id": 1, "rank_id": 2}], 422, "repetida"),
        # uma das modalidades sem a faixa
        (
            [{"modality_id": 1, "rank_id": 1}, {"modality_id": 3, "experience_months": 6}],
            422,
            "faixa",
        ),
        # faixa adulta para 17 anos em uma delas: nada é gravado
        (
            [{"modality_id": 5, "rank_id": 33}, {"modality_id": 1, "rank_id": bjj["Preta"]["id"]}],
            422,
            "17 anos",
        ),
    ]
    for i, (mods, status, text) in enumerate(cases):
        r = await client.post(REGISTER, json=multi_body(f"v{i}@example.com", birth, mods))
        assert r.status_code == status, (i, r.text)
        assert text in str(r.json()["detail"]), (i, r.text)
    # nenhum desses cadastros criou conta
    r = await client.post(
        REGISTER, json=multi_body("v3@example.com", birth, [{"modality_id": 5, "rank_id": 33}])
    )
    assert r.status_code == 201, r.text


async def test_cannot_mix_old_and_new_format(client):
    body = multi_body("misto@example.com", years_ago(30), [{"modality_id": 1, "rank_id": 1}])
    body["modality"] = {"modality_id": 5, "rank_id": 33}
    r = await client.post(REGISTER, json=body)
    assert r.status_code == 422
    assert "modalities" in str(r.json()["detail"])
