"""capa da academia

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-03 17:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0005'
down_revision: str | None = '0004'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Novo tipo de mídia: foto de capa da academia (tatame/fachada)
    op.execute("ALTER TYPE media_purpose ADD VALUE IF NOT EXISTS 'gym_cover'")
    op.add_column('gyms', sa.Column('cover_id', sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f('fk_gyms_cover_id_media_assets'), 'gyms', 'media_assets', ['cover_id'], ['id'],
        ondelete='SET NULL',
    )


def downgrade() -> None:
    op.drop_constraint(op.f('fk_gyms_cover_id_media_assets'), 'gyms', type_='foreignkey')
    op.drop_column('gyms', 'cover_id')
    # Postgres não remove valor de enum: recria o tipo sem 'gym_cover'
    op.execute("DELETE FROM media_assets WHERE purpose = 'gym_cover'")
    op.execute("ALTER TYPE media_purpose RENAME TO media_purpose_old")
    op.execute("CREATE TYPE media_purpose AS ENUM ('avatar', 'gym_logo', 'gallery')")
    op.execute(
        "ALTER TABLE media_assets ALTER COLUMN purpose TYPE media_purpose "
        "USING purpose::text::media_purpose"
    )
    op.execute("DROP TYPE media_purpose_old")
