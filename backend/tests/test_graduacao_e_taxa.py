from datetime import date

import pytest

from app.services.grading import age_on
from tests.conftest import (
    PROFILE,
    auth,
    create_event,
    create_gym,
    register,
    signup_gym,
    verify,
)

REGISTER = "/api/v1/auth/register"


def years_ago(years: int, days: int = 0) -> str:
    """Data de nascimento de quem fez `years` anos `days` dias atrás."""
    from datetime import timedelta

    from app.services.grading import today

    t = today()
    try:
        born = t.replace(year=t.year - years)
    except ValueError:  # 29/02
        born = t.replace(year=t.year - years, day=28)
    return (born - timedelta(days=days)).isoformat()


async def ranks(client, slug: str) -> dict[str, dict]:
    mods = (await client.get("/api/v1/catalog/modalities")).json()
    mod = next(m for m in mods if m["slug"] == slug)
    return {"_mod": mod, **{r["name"]: r for r in mod["ranks"]}}


def athlete_body(email: str, birth: str, modality: dict, **extra) -> dict:
    return {
        "email": email,
        "password": "senha-forte-123",
        "accept_terms": True,
        "role": "athlete",
        "full_name": "Atleta Novo",
        "birth_date": birth,
        "sex": "female",
        "modality": modality,
        "guardian_consent": True,  # parte dos casos é de menores de 18
        "guardian_name": "Maria Responsável Souza",  # e de crianças (menos de 12)
        **extra,
    }


# --- Idade ---------------------------------------------------------------------------


def test_age_counts_full_years():
    assert age_on(date(2010, 12, 4), date(2026, 12, 3)) == 15
    assert age_on(date(2010, 12, 3), date(2026, 12, 3)) == 16
    assert age_on(date(2008, 2, 29), date(2026, 2, 28)) == 17


# --- Catálogo ------------------------------------------------------------------------


async def test_catalog_labels_and_age_ranges(client):
    bjj = await ranks(client, "bjj")
    assert bjj["_mod"]["rank_label"] == "Faixa"
    assert bjj["_mod"]["degrees_min_age"] == 18
    assert [r["name"] for r in bjj["_mod"]["ranks"]] == [
        "Branca",
        "Cinza",
        "Amarela",
        "Laranja",
        "Verde",
        "Azul",
        "Roxa",
        "Marrom",
        "Preta",
    ]
    assert bjj["Cinza"]["max_age"] == 15 and bjj["Azul"]["min_age"] == 16
    assert bjj["Marrom"]["min_age"] == 18

    ll = await ranks(client, "luta_livre")
    assert ll["_mod"]["name"] == "Luta Livre Esportiva"
    assert ll["_mod"]["degrees_min_age"] == 16
    assert ll["Verde"]["max_age"] == 15 and ll["Azul"]["min_age"] == 16

    judo = await ranks(client, "judo")
    assert (judo["Roxa"]["min_age"], judo["Marrom"]["min_age"], judo["Preta"]["min_age"]) == (
        12,
        14,
        16,
    )

    mt = await ranks(client, "muay_thai")
    assert mt["_mod"]["rank_label"] == "Prajied / Kruang"
    assert [r["name"] for r in mt["_mod"]["ranks"]][1] == "Branca ponta Vermelha"
    assert len(mt["_mod"]["ranks"]) == 9

    boxe = await ranks(client, "boxing")
    assert boxe["_mod"]["rank_label"] == "Tempo de prática / Nível"
    assert [r["name"] for r in boxe["_mod"]["ranks"]] == [
        "Iniciante (até 6 meses)",
        "Intermediário (6 meses a 2 anos)",
        "Avançado (mais de 2 anos)",
        "Competidor",
    ]
    tkd = await ranks(client, "taekwondo")
    assert [r["name"] for r in tkd["_mod"]["ranks"]] == [
        "Branca",
        "Amarela",
        "Verde",
        "Azul",
        "Vermelha",
        "Preta",
    ]


# --- Cadastro do atleta --------------------------------------------------------------


async def test_athlete_signup_creates_full_profile(client):
    bjj = await ranks(client, "bjj")
    body = athlete_body(
        "adulta@example.com",
        years_ago(30),
        {"modality_id": 1, "rank_id": bjj["Roxa"]["id"], "degree": 2},
    )
    r = await client.post(REGISTER, json=body)
    assert r.status_code == 201, r.text
    assert r.json()["user"]["profile_completed"] is True
    session = await verify(client, r.json())
    profile = (await client.get("/api/v1/me/athlete-profile", headers=auth(session))).json()
    assert profile["full_name"] == "Atleta Novo"
    assert profile["sex"] == "female"
    assert profile["age"] == 30
    assert profile["birth_date"] == body["birth_date"]
    m = profile["modalities"][0]
    assert (m["rank"]["name"], m["degree"]) == ("Roxa", 2)


@pytest.mark.parametrize(
    ("slug", "age", "rank", "ok"),
    [
        ("bjj", 10, "Cinza", True),
        ("bjj", 15, "Verde", True),
        ("bjj", 15, "Azul", False),  # infanto-juvenil não tem azul
        ("bjj", 16, "Verde", False),  # juvenil não tem verde
        ("bjj", 17, "Roxa", True),
        ("bjj", 17, "Marrom", False),  # marrom/preta só adulto
        ("bjj", 18, "Preta", True),
        ("luta_livre", 12, "Laranja", True),
        ("luta_livre", 16, "Laranja", False),
        ("luta_livre", 16, "Marrom", True),
        ("judo", 11, "Roxa", False),
        ("judo", 12, "Roxa", True),
        ("judo", 13, "Marrom", False),
        ("judo", 15, "Preta", False),
        ("judo", 16, "Preta", True),
        ("muay_thai", 9, "Azul Escuro ponta Preta", True),
        ("taekwondo", 8, "Vermelha", True),
        ("boxing", 20, "Competidor", True),
    ],
)
async def test_rank_depends_on_modality_and_age(client, slug, age, rank, ok):
    catalog = await ranks(client, slug)
    body = athlete_body(
        f"{slug}-{age}-{rank.replace(' ', '')}@example.com".lower(),
        years_ago(age),
        {"modality_id": catalog["_mod"]["id"], "rank_id": catalog[rank]["id"]},
    )
    r = await client.post(REGISTER, json=body)
    assert (r.status_code == 201) is ok, r.text
    if not ok:
        assert f"para {age} anos" in r.json()["detail"]


async def test_degrees_only_where_they_apply(client):
    bjj = await ranks(client, "bjj")
    ll = await ranks(client, "luta_livre")
    judo = await ranks(client, "judo")
    cases = [
        (years_ago(17), {"modality_id": 1, "rank_id": bjj["Azul"]["id"], "degree": 1}, 422),
        (years_ago(18), {"modality_id": 1, "rank_id": bjj["Azul"]["id"], "degree": 4}, 201),
        (years_ago(16), {"modality_id": 2, "rank_id": ll["Azul"]["id"], "degree": 3}, 201),
        (years_ago(30), {"modality_id": 3, "rank_id": judo["Preta"]["id"], "degree": 1}, 422),
        (years_ago(30), {"modality_id": 1, "rank_id": bjj["Preta"]["id"], "degree": 5}, 422),
    ]
    for i, (birth, modality, status) in enumerate(cases):
        r = await client.post(REGISTER, json=athlete_body(f"grau{i}@example.com", birth, modality))
        assert r.status_code == status, (i, r.text)


async def test_signup_requires_birth_sex_and_rank(client):
    bjj = await ranks(client, "bjj")
    good = athlete_body("x@example.com", years_ago(25), {"modality_id": 1, "rank_id": 1})
    for missing in ("birth_date", "sex", "modality"):
        body = {k: v for k, v in good.items() if k != missing}
        assert (await client.post(REGISTER, json=body)).status_code == 422, missing
    # sem graduação numa modalidade que tem graduação
    body = {**good, "modality": {"modality_id": 1, "experience_months": 12}}
    r = await client.post(REGISTER, json=body)
    assert r.status_code == 422 and "faixa" in r.json()["detail"]
    # data no futuro
    r = await client.post(REGISTER, json={**good, "birth_date": "2999-01-01"})
    assert r.status_code == 422
    # faixa de outra modalidade
    body = {**good, "modality": {"modality_id": 3, "rank_id": bjj["Azul"]["id"]}}
    assert (await client.post(REGISTER, json=body)).status_code == 422
    # academia ignora os campos de atleta
    gym = await register(client, "academia@example.com", "gym", birth_date="2000-01-01")
    assert gym["user"]["role"] == "gym"


async def test_edit_profile_applies_same_rules(client, athlete):
    mt = await ranks(client, "muay_thai")
    payload = {
        **PROFILE,
        "birth_date": years_ago(14),
        "sex": "male",
        "modalities": [{"modality_id": 5, "rank_id": mt["Vermelha"]["id"]}],
    }
    r = await client.put("/api/v1/me/athlete-profile", headers=auth(athlete), json=payload)
    assert r.status_code == 200, r.text
    assert r.json()["modalities"][0]["rank"]["name"] == "Vermelha"
    assert r.json()["sex"] == "male" and r.json()["age"] == 14
    # mudar a data para 14 anos derruba uma faixa adulta do BJJ
    payload["modalities"] = [{"modality_id": 1, "rank_id": 4}]  # Marrom
    r = await client.put("/api/v1/me/athlete-profile", headers=auth(athlete), json=payload)
    assert r.status_code == 422


async def test_attendees_show_sex_rank_and_age_only_to_gym(client, gym_owner):
    from tests.test_attendance import _setup

    athlete = await register(client, "lista@example.com", "athlete")
    other = await register(client, "colega@example.com", "athlete")
    _, _, occ_id = await _setup(client, gym_owner)
    for who in (athlete, other):
        await client.post(f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(who), json={})
    url = f"/api/v1/occurrences/{occ_id}/attendees"
    seen_by_gym = (await client.get(url, headers=auth(gym_owner))).json()
    seen_by_athlete = (await client.get(url, headers=auth(other))).json()
    row = next(a for a in seen_by_gym if a["athlete_id"] == athlete["user"]["id"])
    assert row["sex"] == "male" and row["age"] is not None
    assert row["modalities"][0]["rank"]["name"] == "Branca"
    row = next(a for a in seen_by_athlete if a["athlete_id"] == athlete["user"]["id"])
    assert row["sex"] == "male" and row["age"] is None


# --- Taxa de visitante ---------------------------------------------------------------


async def test_visitor_fee_paid_with_pix(client, gym_owner, athlete):
    gym = await create_gym(client, gym_owner)
    assert gym["visitor_fee"] is None
    r = await client.patch(
        f"/api/v1/gyms/{gym['id']}",
        headers=auth(gym_owner),
        json={
            "visitor_fee": "paid",
            "visitor_fee_cents": 2500,
            "visitor_fee_payment": "pix_before",
            "pix_key": "  pix@leao.com.br ",
        },
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert (body["visitor_fee"], body["visitor_fee_cents"]) == ("paid", 2500)
    assert (body["visitor_fee_payment"], body["pix_key"]) == ("pix_before", "pix@leao.com.br")

    # aparece no treino, para o atleta copiar a chave
    ev = await create_event(client, gym_owner, gym["id"])
    occ_id = ev["upcoming_occurrences"][0]["id"]
    detail = (await client.get(f"/api/v1/occurrences/{occ_id}", headers=auth(athlete))).json()
    assert detail["visitor_fee"] == {
        "visitor_fee": "paid",
        "visitor_fee_cents": 2500,
        "visitor_fee_payment": "pix_before",
        "pix_key": "pix@leao.com.br",
    }
    item = (
        await client.get("/api/v1/gyms/directory", headers=auth(athlete), params={"q": "copa"})
    ).json()[0]
    assert item["visitor_fee"] == "paid"

    # voltar para gratuito limpa valor, forma de pagamento e chave
    r = await client.patch(
        f"/api/v1/gyms/{gym['id']}", headers=auth(gym_owner), json={"visitor_fee": "free"}
    )
    body = r.json()
    assert body["visitor_fee"] == "free"
    assert body["visitor_fee_cents"] is None and body["pix_key"] is None
    assert body["visitor_fee_payment"] is None
    detail = (await client.get(f"/api/v1/occurrences/{occ_id}", headers=auth(athlete))).json()
    assert detail["visitor_fee"]["visitor_fee"] == "free"


async def test_visitor_fee_on_signup_and_validation(client, gym_owner):
    tokens = await register(
        client,
        "taxa@example.com",
        "gym",
        gym=signup_gym(visitor_fee="paid", visitor_fee_payment="on_site", visitor_fee_cents=3000),
    )
    gyms = (await client.get("/api/v1/me/gyms", headers=auth(tokens))).json()
    assert gyms[0]["visitor_fee_payment"] == "on_site"
    assert gyms[0]["pix_key"] is None
    # gratuito não guarda chave Pix nem valor
    tokens = await register(
        client,
        "gratis@example.com",
        "gym",
        gym=signup_gym("Grátis", visitor_fee="free", pix_key="123", visitor_fee_cents=10),
    )
    gyms = (await client.get("/api/v1/me/gyms", headers=auth(tokens))).json()
    assert gyms[0]["pix_key"] is None and gyms[0]["visitor_fee_cents"] is None

    gym = await create_gym(client, gym_owner)
    for bad in (
        {"visitor_fee": "talvez"},
        {"visitor_fee": "paid", "visitor_fee_payment": "cartao"},
        {"visitor_fee": "paid", "visitor_fee_cents": -1},
        {"visitor_fee": "paid", "pix_key": "x" * 141},
        {"open_mat_tags": ["kimono"]},
    ):
        r = await client.patch(f"/api/v1/gyms/{gym['id']}", headers=auth(gym_owner), json=bad)
        if "open_mat_tags" in bad:
            assert "open_mat_tags" not in r.json()  # campo antigo não existe mais
        else:
            assert r.status_code == 422, bad
