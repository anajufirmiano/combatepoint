"""graduação por modalidade e idade, sexo/nascimento do atleta e taxa de visitante

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-03 20:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = '0007'
down_revision: str | None = '0006'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

BJJ, LUTA_LIVRE, JUDO, MUAY_THAI, BOXE = 1, 2, 3, 5, 6

# Faixas que entram no catálogo (ordem final e faixa etária)
BJJ_ORDER = [
    # (nome, min_age, max_age)
    ("Branca", None, None),
    ("Cinza", None, 15),
    ("Amarela", None, 15),
    ("Laranja", None, 15),
    ("Verde", None, 15),
    ("Azul", 16, None),
    ("Roxa", 16, None),
    ("Marrom", 18, None),
    ("Preta", 18, None),
]
LUTA_LIVRE_AGES = {
    "Amarela": (None, 15), "Laranja": (None, 15), "Verde": (None, 15),
    "Azul": (16, None), "Roxa": (16, None), "Marrom": (16, None), "Preta": (16, None),
}
JUDO_AGES = {"Roxa": (12, None), "Marrom": (14, None), "Preta": (16, None)}
PRAJIED = [
    "Branca", "Branca ponta Vermelha", "Vermelha", "Vermelha ponta Azul Claro", "Azul Claro",
    "Azul Claro ponta Azul Escuro", "Azul Escuro", "Azul Escuro ponta Preta", "Preta",
]
BOXE_LEVELS = [
    "Iniciante (até 6 meses)", "Intermediário (6 meses a 2 anos)", "Avançado (mais de 2 anos)",
    "Competidor",
]

sex = postgresql.ENUM('male', 'female', name='sex', create_type=False)
visitor_fee = postgresql.ENUM('free', 'paid', name='visitor_fee', create_type=False)
fee_payment = postgresql.ENUM('on_site', 'pix_before', name='fee_payment', create_type=False)


def _set_ages(conn, modality_id: int, ages: dict) -> None:
    for name, (lo, hi) in ages.items():
        conn.execute(
            sa.text(
                "UPDATE modality_ranks SET min_age = :lo, max_age = :hi"
                " WHERE modality_id = :m AND name = :n"
            ),
            {"lo": lo, "hi": hi, "m": modality_id, "n": name},
        )


def _insert_ranks(conn, modality_id: int, names: list[str], start_order: int = 1) -> None:
    next_id = conn.execute(sa.text("SELECT coalesce(max(id), 0) + 1 FROM modality_ranks")).scalar()
    for i, name in enumerate(names):
        conn.execute(
            sa.text(
                "INSERT INTO modality_ranks (id, modality_id, name, sort_order)"
                " VALUES (:id, :m, :n, :o)"
            ),
            {"id": next_id + i, "m": modality_id, "n": name, "o": start_order + i},
        )


def upgrade() -> None:
    conn = op.get_bind()

    # --- Catálogo: rótulo do campo, graus e faixa etária das graduações ---
    op.add_column('modalities', sa.Column('rank_label', sa.Text(), server_default='Faixa', nullable=False))
    op.add_column('modalities', sa.Column('degrees_min_age', sa.SmallInteger(), nullable=True))
    op.add_column('modality_ranks', sa.Column('min_age', sa.SmallInteger(), nullable=True))
    op.add_column('modality_ranks', sa.Column('max_age', sa.SmallInteger(), nullable=True))

    op.execute(f"UPDATE modalities SET degrees_min_age = 18 WHERE id = {BJJ}")
    op.execute(
        f"UPDATE modalities SET degrees_min_age = 16, name = 'Luta Livre Esportiva' WHERE id = {LUTA_LIVRE}"
    )
    op.execute(f"UPDATE modalities SET rank_label = 'Prajied / Kruang' WHERE id = {MUAY_THAI}")
    op.execute(f"UPDATE modalities SET rank_label = 'Tempo de prática / Nível' WHERE id = {BOXE}")

    # Jiu-Jitsu: faixas infantis entram entre a branca e a azul
    _insert_ranks(conn, BJJ, ["Cinza", "Amarela", "Laranja", "Verde"], start_order=100)
    op.execute(f"UPDATE modality_ranks SET sort_order = sort_order + 200 WHERE modality_id = {BJJ}")
    for order, (name, lo, hi) in enumerate(BJJ_ORDER, start=1):
        conn.execute(
            sa.text(
                "UPDATE modality_ranks SET sort_order = :o, min_age = :lo, max_age = :hi"
                " WHERE modality_id = :m AND name = :n"
            ),
            {"o": order, "lo": lo, "hi": hi, "m": BJJ, "n": name},
        )
    _set_ages(conn, LUTA_LIVRE, LUTA_LIVRE_AGES)
    _set_ages(conn, JUDO, JUDO_AGES)
    _insert_ranks(conn, MUAY_THAI, PRAJIED)
    _insert_ranks(conn, BOXE, BOXE_LEVELS)
    # A sequência do id acompanha as linhas inseridas à mão
    op.execute(
        "SELECT setval(pg_get_serial_sequence('modality_ranks', 'id'), "
        "(SELECT max(id) FROM modality_ranks))"
    )

    # --- Atleta: nascimento, sexo e graus; sai o texto livre de faixa/nível ---
    sex.create(conn, checkfirst=True)
    op.add_column('athlete_profiles', sa.Column('birth_date', sa.Date(), nullable=True))
    op.add_column('athlete_profiles', sa.Column('sex', sex, nullable=True))
    op.drop_column('athlete_profiles', 'experience_level')
    op.add_column('athlete_modalities', sa.Column('degree', sa.SmallInteger(), nullable=True))
    op.create_check_constraint(
        op.f('ck_athlete_modalities_degree_range'),
        'athlete_modalities',
        'degree IS NULL OR degree BETWEEN 0 AND 4',
    )

    # --- Academia: taxa de visitante no lugar das tags de formato ---
    visitor_fee.create(conn, checkfirst=True)
    fee_payment.create(conn, checkfirst=True)
    op.add_column('gyms', sa.Column('visitor_fee', visitor_fee, nullable=True))
    op.add_column('gyms', sa.Column('visitor_fee_cents', sa.Integer(), nullable=True))
    op.add_column('gyms', sa.Column('visitor_fee_payment', fee_payment, nullable=True))
    op.add_column('gyms', sa.Column('pix_key', sa.Text(), nullable=True))
    # Quem já tinha marcado "Gratuito" ou "Taxa de visitante" não perde a informação
    op.execute("UPDATE gyms SET visitor_fee = 'free' WHERE 'free' = ANY(open_mat_tags)")
    op.execute("UPDATE gyms SET visitor_fee = 'paid' WHERE 'visitor_fee' = ANY(open_mat_tags)")
    op.drop_column('gyms', 'open_mat_tags')


def downgrade() -> None:
    conn = op.get_bind()
    op.add_column(
        'gyms',
        sa.Column(
            'open_mat_tags', postgresql.ARRAY(sa.Text()),
            server_default=sa.text("'{}'::text[]"), nullable=False,
        ),
    )
    op.execute("UPDATE gyms SET open_mat_tags = ARRAY['free'] WHERE visitor_fee = 'free'")
    op.execute("UPDATE gyms SET open_mat_tags = ARRAY['visitor_fee'] WHERE visitor_fee = 'paid'")
    for col in ('pix_key', 'visitor_fee_payment', 'visitor_fee_cents', 'visitor_fee'):
        op.drop_column('gyms', col)
    fee_payment.drop(conn, checkfirst=True)
    visitor_fee.drop(conn, checkfirst=True)

    op.drop_constraint(op.f('ck_athlete_modalities_degree_range'), 'athlete_modalities', type_='check')
    op.drop_column('athlete_modalities', 'degree')
    op.add_column('athlete_profiles', sa.Column('experience_level', sa.Text(), nullable=True))
    op.drop_column('athlete_profiles', 'sex')
    op.drop_column('athlete_profiles', 'birth_date')
    sex.drop(conn, checkfirst=True)

    # Graduações novas saem; quem as usava volta para "só tempo de prática"
    new_ranks = (
        f"SELECT id FROM modality_ranks WHERE (modality_id IN ({MUAY_THAI}, {BOXE}))"
        f" OR (modality_id = {BJJ} AND name IN ('Cinza', 'Amarela', 'Laranja', 'Verde'))"
    )
    op.execute(
        "UPDATE athlete_modalities SET experience_months = coalesce(experience_months, 0),"
        f" rank_id = NULL WHERE rank_id IN ({new_ranks})"
    )
    op.execute(f"DELETE FROM modality_ranks WHERE id IN ({new_ranks})")
    op.execute(f"UPDATE modality_ranks SET sort_order = sort_order + 200 WHERE modality_id = {BJJ}")
    for order, name in enumerate(["Branca", "Azul", "Roxa", "Marrom", "Preta"], start=1):
        conn.execute(
            sa.text("UPDATE modality_ranks SET sort_order = :o WHERE modality_id = :m AND name = :n"),
            {"o": order, "m": BJJ, "n": name},
        )
    op.execute(f"UPDATE modalities SET name = 'Luta-Livre Esportiva' WHERE id = {LUTA_LIVRE}")
    op.drop_column('modality_ranks', 'max_age')
    op.drop_column('modality_ranks', 'min_age')
    op.drop_column('modalities', 'degrees_min_age')
    op.drop_column('modalities', 'rank_label')
