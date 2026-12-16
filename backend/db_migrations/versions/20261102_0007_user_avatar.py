"""Profile photo: users.avatar_path.

Revision ID: 0007
Revises: 0006
Create Date: 2026-11-02

Additive. Holds the path of a user's uploaded photo under /static/uploads/avatars/. Existing users keep NULL and go on
showing the first letter of their name.
"""
from alembic import op
import sqlalchemy as sa

revision = '0007'
down_revision = '0006'
branch_labels = None
depends_on = None

def upgrade():
    if 'avatar_path' in {c['name'] for c in sa.inspect(op.get_bind()).get_columns('users')}:
        return
    op.execute('ALTER TABLE users ADD COLUMN avatar_path VARCHAR(200)')

def downgrade():
    pass
