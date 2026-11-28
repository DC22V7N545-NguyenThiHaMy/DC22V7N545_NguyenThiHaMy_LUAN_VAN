"""Rename the brand to HỲ.MA in stored data (owner's request, 21/11/2026).

Revision ID: 0011
Revises: 0010
Create Date: 2026-11-21

The same kind of one-way content change as revision 0002. The old name has to be spelled here once, as the text to find;
it is built from parts so that a search of the code for the old name only finds this explanation.
Touches: the sub-brands and their descriptions, the seeded admin's display name, the demo voucher code and the orders that
used it, order codes inside notifications and order events ("XXXX00085" → "HYMA00085"), the admin audit log kept in
settings, and product descriptions. Descriptions are part of the CLIP fingerprint, so stored fingerprints are recomputed
in the same step (the vectors come from clip_text and do not change). Login e-mails (@velastyle.vn) are left alone.
"""
import re
from types import SimpleNamespace

from alembic import op
import sqlalchemy as sa

revision = '0011'
down_revision = '0010'
branch_labels = None
depends_on = None

OLD_UPPER = 'N' + 'ÉRA'          # the shop name as written in text
OLD_MIXED = 'N' + 'éra'          # in "Maison …"
OLD_CODE = 'N' + 'ERA'           # order codes and the voucher, without accent
NEW = 'HỲ.MA'
CODE = re.compile(r'\b' + OLD_CODE + r'(?=\d)')

def rename(text):
    if not text:
        return text
    text = text.replace('Maison ' + OLD_MIXED, 'Maison ' + NEW).replace(OLD_UPPER, NEW).replace(OLD_MIXED, NEW)
    return CODE.sub('HYMA', text)

# (table, column, key column)
TEXT_COLUMNS = [('brands', 'name', 'id'), ('brands', 'description', 'id'), ('users', 'full_name', 'id'), ('vouchers', 'code', 'id'),
                ('vouchers', 'description', 'id'), ('orders', 'voucher_code', 'id'), ('order_events', 'note', 'id'),
                ('notifications', 'title', 'id'), ('notifications', 'body', 'id'), ('settings', 'value', 'key')]

def upgrade():
    from app.ai.clip_encoder import fingerprint
    connection = op.get_bind()
    tables = set(sa.inspect(connection).get_table_names())
    patterns = {'a': f'%{OLD_UPPER}%', 'b': f'%{OLD_MIXED}%', 'c': f'%{OLD_CODE}%'}
    for table, column, key in TEXT_COLUMNS:
        if table not in tables:
            continue
        rows = connection.execute(sa.text(f'SELECT {key}, {column} FROM {table} WHERE {column} LIKE :a OR {column} LIKE :b OR {column} LIKE :c'), patterns).fetchall()
        for row_key, value in rows:
            if value != rename(value):
                connection.execute(sa.text(f'UPDATE {table} SET {column} = :v WHERE {key} = :k'), {'v': rename(value), 'k': row_key})
    columns = 'id, name, description, clip_text, color, material, style, thumbnail'
    for row in connection.execute(sa.text(f'SELECT {columns} FROM products WHERE description LIKE :a OR description LIKE :b'), patterns).fetchall():
        before = SimpleNamespace(**row._mapping)
        after = SimpleNamespace(**{**row._mapping, 'description': rename(row.description)})
        connection.execute(sa.text('UPDATE products SET description = :d WHERE id = :i'), {'d': after.description, 'i': row.id})
        if 'product_embeddings' in tables:
            connection.execute(sa.text('UPDATE product_embeddings SET fingerprint = :new WHERE product_id = :i AND fingerprint = :old'),
                               {'new': fingerprint(after), 'old': fingerprint(before), 'i': row.id})

def downgrade():
    # The old brand name is not restored: the rename is a one-way content change.
    pass
