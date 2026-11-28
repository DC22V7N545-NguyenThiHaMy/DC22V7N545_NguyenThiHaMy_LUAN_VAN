"""Rename the brand VELASTYLE / VELA to HỲ.MA in stored demo data.

Revision ID: 0002
Revises: 0001
Create Date: 2026-10-27

Touches brand names and descriptions, the seeded admin's display name and product descriptions. Product descriptions are part of
the CLIP embedding fingerprint, so the stored fingerprints are recomputed in the same step; the vectors themselves do not change
(they are built from clip_text), which saves regenerating every embedding. Login e-mails (@velastyle.vn) are left alone.
"""
from types import SimpleNamespace

from alembic import op
import sqlalchemy as sa

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None

REPLACEMENTS = [('VELASTYLE', 'HỲ.MA'), ('Maison Vela', 'Maison HỲ.MA'), ('VELA', 'HỲ.MA')]

def rename(text):
    for old, new in REPLACEMENTS:
        text = text.replace(old, new)
    return text

def upgrade():
    from app.ai.clip_encoder import fingerprint
    connection = op.get_bind()
    for table, column in [('brands', 'name'), ('brands', 'description'), ('users', 'full_name')]:
        for row_id, value in connection.execute(sa.text(f'SELECT id, {column} FROM {table} WHERE {column} LIKE :p'), {'p': '%VELA%'}).fetchall():
            if value != rename(value):
                connection.execute(sa.text(f'UPDATE {table} SET {column} = :v WHERE id = :i'), {'v': rename(value), 'i': row_id})
    columns = 'id, name, description, clip_text, color, material, style, thumbnail'
    for row in connection.execute(sa.text(f'SELECT {columns} FROM products WHERE description LIKE :p'), {'p': '%VELA%'}).fetchall():
        before = SimpleNamespace(**row._mapping)
        after = SimpleNamespace(**{**row._mapping, 'description': rename(row.description)})
        connection.execute(sa.text('UPDATE products SET description = :d WHERE id = :i'), {'d': after.description, 'i': row.id})
        connection.execute(sa.text('UPDATE product_embeddings SET fingerprint = :new WHERE product_id = :i AND fingerprint = :old'),
                           {'new': fingerprint(after), 'old': fingerprint(before), 'i': row.id})

def downgrade():
    # The old brand name is not restored: the rename is a one-way content change.
    pass
