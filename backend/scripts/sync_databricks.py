"""Exporta os dados do CombatePoint (PostgreSQL/PostGIS) para um Volume do Databricks.

O script roda perto do banco (no seu computador ou na VPS), lê as tabelas e envia
um arquivo .parquet por tabela para o Unity Catalog Volume pela API do Databricks.
Assim o banco nunca precisa ser exposto para fora.

Variáveis de ambiente:
    DATABASE_URL            mesma URL da API (aceita postgresql+asyncpg://...)
    DATABRICKS_HOST         ex.: https://dbc-1234abcd-5678.cloud.databricks.com
    DATABRICKS_TOKEN        token pessoal (PAT) ou de service principal
    DATABRICKS_VOLUME_PATH  padrão /Volumes/workspace/combatepoint/landing

Uso no Docker (a imagem da API já traz as dependências):
    docker compose exec api uv run python scripts/sync_databricks.py

Uso fora do Docker (dentro de backend/):
    uv run --group databricks python -m scripts.sync_databricks
    uv run --group databricks python -m scripts.sync_databricks --dry-run var/export
    uv run --group databricks python -m scripts.sync_databricks --tables gyms checkins

Cada tabela vai para <volume>/<tabela>/<tabela>.parquet e é sobrescrita a cada
execução (foto completa do momento, coluna _exported_at em UTC).

Nunca exportados: users.password_hash, refresh_tokens, password_reset_codes,
push_devices (tokens de push), event_occurrences.checkin_code (código do QR de
check-in), gyms.pix_key e users.email (dado pessoal sem uso analítico).
Localização pessoal do atleta (casa e ponto do check-in) sai arredondada para 2 casas
decimais (~1 km): dá para analisar por bairro sem revelar o endereço de ninguém.
"""

from __future__ import annotations

import sys
from pathlib import Path

# Permite rodar como arquivo (python scripts/x.py) além de módulo (python -m scripts.x).
_BACKEND_ROOT = str(Path(__file__).resolve().parent.parent)
if _BACKEND_ROOT not in sys.path:
    sys.path.insert(0, _BACKEND_ROOT)

import argparse
import io
import os
from datetime import UTC, datetime
from urllib.parse import urlsplit

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Connection, make_url

DEFAULT_VOLUME_PATH = "/Volumes/workspace/combatepoint/landing"

# Uma consulta por arquivo exportado. Regras:
# - UUIDs saem como texto (o Parquet não tem tipo UUID que o Spark leia direto);
# - pontos PostGIS (geography) viram colunas numéricas latitude/longitude;
# - nada de senha, token, código de check-in ou chave Pix.
QUERIES: dict[str, str] = {
    # Usuários (atletas e academias), sem password_hash, e-mail nem nome (minimização,
    # LGPD art. 6º, III: análise não precisa saber quem é a pessoa)
    "users": """
        SELECT
            u.id::text            AS user_id,
            u.role::text          AS role,
            u.home_gym_id::text   AS home_gym_id,
            u.home_gym_name,
            u.is_active,
            u.last_login_at,
            u.created_at,
            u.updated_at
        FROM users u
    """,
    # Perfil do atleta sem nome, bio nem localização (pseudonimizado pelo id)
    "athletes": """
        SELECT
            a.user_id::text                      AS athlete_id,
            a.birth_date,
            a.sex::text                          AS sex,
            a.city,
            a.neighborhood,
            a.approx_weight_kg::float8           AS approx_weight_kg,
            a.avatar_id IS NOT NULL              AS has_avatar,
            u.home_gym_id::text                  AS home_gym_id,
            u.home_gym_name,
            u.is_active,
            a.created_at,
            a.updated_at
        FROM athlete_profiles a
        JOIN users u ON u.id = a.user_id
    """,
    # Modalidades e graduação de cada atleta (uma linha por atleta x modalidade)
    "athlete_modalities": """
        SELECT
            am.athlete_id::text   AS athlete_id,
            m.slug                AS modality,
            m.category::text      AS modality_category,
            r.name                AS rank_name,
            r.sort_order          AS rank_order,
            am.degree,
            am.experience_months
        FROM athlete_modalities am
        JOIN modalities m ON m.id = am.modality_id
        LEFT JOIN modality_ranks r ON r.id = am.rank_id
    """,
    # Academias, com o pino convertido em latitude/longitude (sem pix_key)
    "gyms": """
        SELECT
            g.id::text                    AS gym_id,
            g.owner_user_id::text         AS owner_user_id,
            g.name,
            g.slug,
            g.description,
            g.street,
            g.number,
            g.complement,
            g.neighborhood,
            g.city,
            g.state,
            g.postal_code,
            g.country,
            ST_Y(g.location::geometry)    AS latitude,
            ST_X(g.location::geometry)    AS longitude,
            g.phone,
            g.whatsapp,
            g.email::text                 AS email,
            g.instagram,
            g.website,
            g.house_rules,
            g.head_instructor,
            g.visitor_fee::text           AS visitor_fee,
            g.visitor_fee_cents,
            g.visitor_fee_payment::text   AS visitor_fee_payment,
            g.is_verified,
            g.logo_id IS NOT NULL         AS has_logo,
            g.cover_id IS NOT NULL        AS has_cover,
            ARRAY(
                SELECT m.slug FROM gym_modalities gm
                JOIN modalities m ON m.id = gm.modality_id
                WHERE gm.gym_id = g.id ORDER BY m.id
            )                             AS modalities,
            g.created_at,
            g.updated_at
        FROM gyms g
    """,
    # Open mats: a regra do treino (tipo, nível, acesso, recorrência)
    "open_mats": """
        SELECT
            e.id::text                    AS open_mat_id,
            e.gym_id::text                AS gym_id,
            e.created_by::text            AS created_by,
            e.title,
            e.description,
            e.training_type::text         AS training_type,
            e.level::text                 AS level,
            e.access_mode::text           AS access_mode,
            e.price_type::text            AS price_type,
            e.price_cents,
            e.capacity,
            ST_Y(e.location::geometry)    AS latitude,
            ST_X(e.location::geometry)    AS longitude,
            e.address_override,
            e.timezone,
            e.first_starts_at,
            e.duration_minutes,
            e.rrule,
            e.rrule IS NOT NULL           AS is_recurring,
            e.recurrence_until,
            e.status::text                AS status,
            e.published_at,
            ARRAY(
                SELECT m.slug FROM event_modalities em
                JOIN modalities m ON m.id = em.modality_id
                WHERE em.event_id = e.id ORDER BY m.id
            )                             AS modalities,
            e.created_at,
            e.updated_at
        FROM events e
    """,
    # Cada data concreta de um open mat (sem o código do QR de check-in)
    "open_mat_occurrences": """
        SELECT
            o.id::text                    AS occurrence_id,
            o.event_id::text              AS open_mat_id,
            o.gym_id::text                AS gym_id,
            o.original_starts_at,
            o.starts_at,
            o.ends_at,
            o.status::text                AS status,
            o.is_exception,
            o.cancel_reason,
            o.confirmed_count,
            ST_Y(o.location::geometry)    AS latitude,
            ST_X(o.location::geometry)    AS longitude,
            o.created_at,
            o.updated_at
        FROM event_occurrences o
    """,
    # Presenças ("Eu vou") e check-ins (checked_in_at preenchido = fez check-in)
    "checkins": """
        SELECT
            a.id::text                            AS attendance_id,
            a.occurrence_id::text                 AS occurrence_id,
            o.event_id::text                      AS open_mat_id,
            o.gym_id::text                        AS gym_id,
            a.athlete_id::text                    AS athlete_id,
            a.status::text                        AS status,
            a.equipment_ack,
            a.decided_at,
            a.rejection_reason,
            a.checked_in_at,
            a.checked_in_at IS NOT NULL           AS did_check_in,
            a.checkin_method::text                AS checkin_method,
            a.created_at,
            a.updated_at
        FROM attendances a
        JOIN event_occurrences o ON o.id = a.occurrence_id
    """,
    # Conquistas de check-in (marcos de open mats). Só os campos do marco: nada de
    # nome, título ou mensagem; o atleta segue pseudonimizado pelo user_id.
    "user_milestones": """
        SELECT
            um.id::text                   AS id,
            um.user_id::text              AS user_id,
            um.milestone_code,
            um.checkin_count,
            um.days_since_first_checkin,
            um.unlocked_at
        FROM user_milestones um
    """,
    # Mural de fotos (galeria da academia e do treino) com dados do arquivo
    "photo_wall": """
        SELECT
            p.id::text                AS photo_id,
            p.media_id::text          AS media_id,
            p.gym_id::text            AS gym_id,
            p.occurrence_id::text     AS occurrence_id,
            p.author_user_id::text    AS author_user_id,
            p.kind::text              AS kind,
            p.caption,
            p.status::text            AS status,
            m.storage_key,
            m.content_type,
            m.size_bytes,
            m.width,
            m.height,
            p.created_at
        FROM gallery_photos p
        JOIN media_assets m ON m.id = p.media_id
    """,
    # Catálogos, para traduzir slugs em nomes nos painéis
    "modalities": """
        SELECT id, slug, name, category::text AS category, rank_label, degrees_min_age
        FROM modalities
    """,
    "modality_ranks": """
        SELECT r.id, m.slug AS modality, r.name, r.sort_order, r.min_age, r.max_age
        FROM modality_ranks r
        JOIN modalities m ON m.id = r.modality_id
    """,
}


def sync_database_url(url: str) -> str:
    """Troca o driver assíncrono da API (asyncpg) pelo psycopg síncrono."""
    parsed = make_url(url)
    if not parsed.drivername.startswith("postgresql"):
        raise SystemExit(f"DATABASE_URL precisa ser PostgreSQL, veio {parsed.drivername!r}")
    return parsed.set(drivername="postgresql+psycopg").render_as_string(hide_password=False)


# Tipo Arrow de cada coluna, pelo OID do tipo no Postgres. Com o schema fixo, uma
# coluna toda nula (ou uma tabela vazia) sai com o tipo certo, e não "null", que o
# Spark não lê e que mudaria o schema entre uma execução e outra.
PG_TO_ARROW: dict[int, pa.DataType] = {
    16: pa.bool_(),  # boolean
    20: pa.int64(),  # bigint
    21: pa.int16(),  # smallint
    23: pa.int32(),  # integer
    25: pa.string(),  # text
    700: pa.float32(),  # real
    701: pa.float64(),  # double precision
    1009: pa.list_(pa.string()),  # text[]
    1042: pa.string(),  # char(n)
    1043: pa.string(),  # varchar
    1082: pa.date32(),  # date
    1114: pa.timestamp("us"),  # timestamp
    1184: pa.timestamp("us", tz="UTC"),  # timestamptz
}
EXPORTED_AT = pa.field("_exported_at", pa.timestamp("us", tz="UTC"), nullable=False)


def extract(conn: Connection, name: str, exported_at: datetime) -> tuple[pd.DataFrame, pa.Schema]:
    """Roda a consulta e devolve o DataFrame e o schema Arrow das colunas."""
    result = conn.execute(text(QUERIES[name]))
    fields = []
    for column in result.cursor.description:
        arrow_type = PG_TO_ARROW.get(column.type_code)
        if arrow_type is None:
            raise SystemExit(
                f"{name}.{column.name}: tipo Postgres OID {column.type_code} sem mapeamento; "
                "faça cast na consulta (ex.: ::text, ::float8)."
            )
        fields.append(pa.field(column.name, arrow_type))
    df = pd.DataFrame.from_records(result.fetchall(), columns=list(result.keys()))
    df[EXPORTED_AT.name] = pd.Timestamp(exported_at)
    return df, pa.schema([*fields, EXPORTED_AT])


def to_parquet_bytes(df: pd.DataFrame, schema: pa.Schema) -> bytes:
    table = pa.Table.from_pandas(df, schema=schema, preserve_index=False)
    buf = io.BytesIO()
    pq.write_table(table, buf)
    return buf.getvalue()


def remote_path(volume_path: str, name: str) -> str:
    return f"{volume_path.rstrip('/')}/{name}/{name}.parquet"


def parse_args(argv: list[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--tables",
        nargs="+",
        choices=sorted(QUERIES),
        metavar="TABELA",
        help=f"exporta só estas (padrão: todas). Opções: {', '.join(QUERIES)}",
    )
    parser.add_argument(
        "--dry-run",
        type=Path,
        metavar="PASTA",
        help="grava os .parquet nesta pasta local em vez de enviar ao Databricks",
    )
    return parser.parse_args(argv)


def required_env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise SystemExit(f"Defina a variável de ambiente {name}.")
    return value


def workspace_host(value: str) -> str:
    """Só esquema + domínio: aceita a URL copiada do navegador (/settings/...?o=...)."""
    parts = urlsplit(value if "://" in value else f"https://{value}")
    if not parts.netloc:
        raise SystemExit(f"DATABRICKS_HOST inválido: {value!r}")
    return f"{parts.scheme}://{parts.netloc}"


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    tables = args.tables or list(QUERIES)
    database_url = sync_database_url(required_env("DATABASE_URL"))
    volume_path = os.environ.get("DATABRICKS_VOLUME_PATH", "").strip() or DEFAULT_VOLUME_PATH

    workspace = None
    if args.dry_run is None:
        if not volume_path.startswith("/Volumes/"):
            raise SystemExit("DATABRICKS_VOLUME_PATH precisa começar com /Volumes/")
        from databricks.sdk import WorkspaceClient

        workspace = WorkspaceClient(
            host=workspace_host(required_env("DATABRICKS_HOST")),
            token=required_env("DATABRICKS_TOKEN"),
        )

    exported_at = datetime.now(UTC)
    engine = create_engine(database_url)
    # Uma transação só leitura e REPEATABLE READ: todas as tabelas saem do mesmo instante
    with engine.connect().execution_options(
        isolation_level="REPEATABLE READ", postgresql_readonly=True
    ) as conn:
        for name in tables:
            df, schema = extract(conn, name, exported_at)
            data = to_parquet_bytes(df, schema)
            if workspace is None:
                target = args.dry_run / name / f"{name}.parquet"
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)
            else:
                target = remote_path(volume_path, name)
                workspace.files.upload(target, io.BytesIO(data), overwrite=True)
            print(f"{name:<22} {len(df):>7} linhas  {len(data) / 1024:>8.1f} KB  -> {target}")
    engine.dispose()
    print(f"Exportação concluída em {exported_at:%Y-%m-%d %H:%M:%S} UTC.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
