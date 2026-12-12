import io

import pandas as pd
import pytest

from scripts import sync_databricks
from tests.conftest import (
    COPACABANA,
    TEST_DB_URL,
    athlete_with_profile,
    auth,
    create_event,
    create_gym,
    start_now,
    upload_image,
)

FORBIDDEN_COLUMNS = {"password_hash", "token_hash", "code_hash", "checkin_code", "pix_key"}


async def _populate(client, gym_owner, db):
    """Academia, open mat, um atleta com check-in por GPS e uma foto no mural."""
    athlete = await athlete_with_profile(client, "export@example.com", "Atleta Export")
    gym = await create_gym(client, gym_owner)
    ev = await create_event(client, gym_owner, gym["id"])
    occ_id = ev["upcoming_occurrences"][0]["id"]
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/attendance", headers=auth(athlete), json={}
    )
    assert r.status_code == 201, r.text
    await start_now(db, occ_id)
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/check-in",
        headers=auth(athlete),
        json={"method": "gps", "location": COPACABANA},
    )
    assert r.status_code == 200, r.text
    img = await upload_image(client, athlete)
    r = await client.post(
        f"/api/v1/occurrences/{occ_id}/photos",
        headers=auth(athlete),
        json={"media_ids": [img["id"]], "caption": "Mural"},
    )
    assert r.status_code == 201, r.text
    return gym, ev, occ_id


@pytest.fixture
def db_env(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", TEST_DB_URL)


def test_database_url_uses_sync_driver():
    url = sync_databricks.sync_database_url("postgresql+asyncpg://u:p%40ss@db:5432/combatepoint")
    assert url == "postgresql+psycopg://u:p%40ss@db:5432/combatepoint"
    with pytest.raises(SystemExit):
        sync_databricks.sync_database_url("sqlite:///x.db")


async def test_dry_run_exports_every_table(client, gym_owner, db, db_env, tmp_path):
    gym, ev, occ_id = await _populate(client, gym_owner, db)

    assert sync_databricks.main(["--dry-run", str(tmp_path)]) == 0

    frames = {
        name: pd.read_parquet(tmp_path / name / f"{name}.parquet")
        for name in sync_databricks.QUERIES
    }
    for name, df in frames.items():
        assert not FORBIDDEN_COLUMNS & set(df.columns), name
        assert "_exported_at" in df.columns, name
    assert "email" not in frames["users"].columns

    assert set(frames["users"]["role"]) == {"athlete", "gym"}
    # Minimização: o Databricks não recebe nome, bio nem localização de atletas
    assert len(frames["athletes"]) == 1
    assert not {"full_name", "bio", "home_latitude"} & set(frames["athletes"].columns)
    assert "full_name" not in frames["users"].columns
    assert frames["athlete_modalities"]["modality"].tolist() == ["bjj"]

    g = frames["gyms"].set_index("gym_id").loc[gym["id"]]
    assert g["latitude"] == pytest.approx(COPACABANA["lat"])
    assert g["longitude"] == pytest.approx(COPACABANA["lng"])
    assert list(g["modalities"]) == ["bjj", "muay_thai"]

    om = frames["open_mats"].iloc[0]
    assert om["open_mat_id"] == ev["id"] and om["training_type"] == "open_mat"
    assert om["latitude"] == pytest.approx(COPACABANA["lat"])
    assert occ_id in set(frames["open_mat_occurrences"]["occurrence_id"])

    ck = frames["checkins"].iloc[0]
    assert ck["occurrence_id"] == occ_id and ck["gym_id"] == gym["id"]
    assert bool(ck["did_check_in"]) and ck["checkin_method"] == "gps"
    # O ponto do check-in não é mais guardado, então não sai para o Databricks
    assert "checkin_latitude" not in frames["checkins"].columns
    assert str(frames["checkins"]["checked_in_at"].dtype).startswith("datetime64")

    # Conquistas: só os campos do marco, sem nome, título ou mensagem (LGPD)
    um = frames["user_milestones"]
    assert set(um.columns) == {
        "id",
        "user_id",
        "milestone_code",
        "checkin_count",
        "days_since_first_checkin",
        "unlocked_at",
        "_exported_at",
    }
    assert um.iloc[0]["milestone_code"] == "open_mats_1" and um.iloc[0]["checkin_count"] == 1
    assert um.iloc[0]["user_id"] in set(frames["athletes"]["athlete_id"])
    assert str(um["unlocked_at"].dtype).startswith("datetime64")

    photo = frames["photo_wall"].iloc[0]
    assert photo["kind"] == "athlete" and photo["caption"] == "Mural"
    assert photo["occurrence_id"] == occ_id and photo["width"] == 1080

    assert len(frames["modalities"]) >= 6 and len(frames["modality_ranks"]) > 0


async def test_uploads_parquet_to_volume(monkeypatch, db_env, gym_owner, client):
    await create_gym(client, gym_owner)
    uploads: dict[str, tuple[bytes, bool]] = {}

    class FakeFiles:
        def upload(self, path, contents, *, overwrite=None):
            uploads[path] = (contents.read(), overwrite)

    class FakeWorkspace:
        def __init__(self, host, token):
            assert (host, token) == ("https://exemplo.cloud.databricks.com", "dapi-falso")
            self.files = FakeFiles()

    import databricks.sdk

    monkeypatch.setattr(databricks.sdk, "WorkspaceClient", FakeWorkspace)
    monkeypatch.setenv("DATABRICKS_HOST", "https://exemplo.cloud.databricks.com")
    monkeypatch.setenv("DATABRICKS_TOKEN", "dapi-falso")
    monkeypatch.delenv("DATABRICKS_VOLUME_PATH", raising=False)

    assert sync_databricks.main(["--tables", "gyms", "users"]) == 0

    base = "/Volumes/workspace/combatepoint/landing"
    assert set(uploads) == {f"{base}/gyms/gyms.parquet", f"{base}/users/users.parquet"}
    data, overwrite = uploads[f"{base}/gyms/gyms.parquet"]
    assert overwrite is True
    assert len(pd.read_parquet(io.BytesIO(data))) == 2  # a do cadastro + a criada aqui


def test_requires_databricks_credentials(monkeypatch, db_env):
    monkeypatch.delenv("DATABRICKS_HOST", raising=False)
    monkeypatch.delenv("DATABRICKS_TOKEN", raising=False)
    with pytest.raises(SystemExit, match="DATABRICKS_HOST"):
        sync_databricks.main([])


async def test_empty_tables_keep_typed_schema(db_env, tmp_path):
    import pyarrow.parquet as pq

    assert sync_databricks.main(["--dry-run", str(tmp_path), "--tables", "checkins"]) == 0
    schema = pq.read_schema(tmp_path / "checkins" / "checkins.parquet")
    assert str(schema.field("did_check_in").type) == "bool"
    assert str(schema.field("checked_in_at").type) == "timestamp[us, tz=UTC]"
    assert pq.read_metadata(tmp_path / "checkins" / "checkins.parquet").num_rows == 0


@pytest.mark.parametrize(
    "value",
    [
        "https://dbc-1.cloud.databricks.com",
        "https://dbc-1.cloud.databricks.com/",
        "https://dbc-1.cloud.databricks.com/settings/user/developer/access-tokens?o=123",
        "dbc-1.cloud.databricks.com",
    ],
)
def test_workspace_host_keeps_only_scheme_and_domain(value):
    assert sync_databricks.workspace_host(value) == "https://dbc-1.cloud.databricks.com"


def test_scripts_import_app_when_run_as_files():
    """Rodando como arquivo (python scripts/x.py, sem -m e sem PYTHONPATH) acham o pacote app."""
    import os
    import subprocess
    import sys
    from pathlib import Path

    scripts = Path(__file__).resolve().parent.parent / "scripts"
    code = (
        "import importlib.util, sys\n"
        "spec = importlib.util.spec_from_file_location('s', sys.argv[1])\n"
        "spec.loader.exec_module(importlib.util.module_from_spec(spec))\n"
    )
    env = {k: v for k, v in os.environ.items() if k != "PYTHONPATH"}
    for script in ("seed_dev.py", "sync_databricks.py"):
        r = subprocess.run(
            [sys.executable, "-c", code, str(scripts / script)],
            cwd=scripts,
            env=env,
            capture_output=True,
            text=True,
        )
        assert r.returncode == 0, r.stderr
