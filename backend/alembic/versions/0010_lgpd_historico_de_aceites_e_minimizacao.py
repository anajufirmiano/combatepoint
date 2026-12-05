"""LGPD: histórico de aceites e fim da localização de casa e do ponto do check-in

- consent_records: cada aceite (Termos/Política com a versão, autorização do
  responsável de menor, declaração de maioridade de quem cadastra academia) vira
  uma linha com data/hora e IP, sem sobrescrever os anteriores (art. 8º, § 2º).
  Os aceites já gravados em users entram no histórico (sem IP, que não existia).
- athlete_profiles.home_location: nenhuma tela usava; o app parou de pedir
  (minimização, art. 6º, III). Os pontos guardados são apagados.
- attendances.checkin_location: a distância é conferida na hora do check-in e o
  ponto não era lido por nada; deixa de ser guardado e os pontos são apagados.

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-05 18:00:00
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "consent_records",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(length=16), nullable=False),
        sa.Column("version", sa.Text(), nullable=True),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ip", sa.String(length=64), nullable=True),
        sa.Column("detail", sa.Text(), nullable=True),
        sa.Column("id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_consent_records_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_consent_records")),
    )
    op.create_index(
        op.f("ix_consent_records_user_id"), "consent_records", ["user_id"], unique=False
    )
    op.execute(
        """
        INSERT INTO consent_records (user_id, kind, version, accepted_at)
        SELECT id, 'terms', terms_version, terms_accepted_at
        FROM users WHERE terms_accepted_at IS NOT NULL
        """
    )
    op.execute(
        """
        INSERT INTO consent_records (user_id, kind, accepted_at)
        SELECT id, 'guardian', guardian_consent_at
        FROM users WHERE guardian_consent_at IS NOT NULL
        """
    )
    op.execute("DROP INDEX IF EXISTS ix_athlete_profiles_home_location")
    op.drop_column("athlete_profiles", "home_location")
    op.drop_column("attendances", "checkin_location")


def downgrade() -> None:
    # As colunas voltam vazias: os pontos apagados não são recuperáveis.
    op.add_column(
        "attendances",
        sa.Column(
            "checkin_location",
            geoalchemy2.types.Geography(geometry_type="POINT", srid=4326, spatial_index=False),
            nullable=True,
        ),
    )
    op.add_column(
        "athlete_profiles",
        sa.Column(
            "home_location",
            geoalchemy2.types.Geography(geometry_type="POINT", srid=4326, spatial_index=False),
            nullable=True,
        ),
    )
    op.create_index(
        "ix_athlete_profiles_home_location",
        "athlete_profiles",
        ["home_location"],
        unique=False,
        postgresql_using="gist",
    )
    op.drop_index(op.f("ix_consent_records_user_id"), table_name="consent_records")
    op.drop_table("consent_records")
