"""Facebook login: users.facebook_id.

Revision ID: 0008
Revises: 0007
Create Date: 2026-11-10

Additive. Holds the Facebook user id for accounts that sign in with Facebook. Existing users keep NULL.
"""
from alembic import op
import sqlalchemy as sa

revision = '0008'
down_revision = '0007'
branch_labels = None
depends_on = None

def upgrade():
    bind = op.get_bind()
    if 'facebook_id' not in {c['name'] for c in sa.inspect(bind).get_columns('users')}:
        op.execute('ALTER TABLE users ADD COLUMN facebook_id VARCHAR(64)')
    op.execute('CREATE UNIQUE INDEX IF NOT EXISTS ix_users_facebook_id ON users (facebook_id)')

def downgrade():
    pass
