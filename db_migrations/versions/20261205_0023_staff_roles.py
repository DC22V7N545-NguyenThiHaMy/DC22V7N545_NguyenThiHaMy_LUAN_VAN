"""Staff roles: staff_roles and users.staff_role_id.

Revision ID: 0023
Revises: 0022
Create Date: 2026-12-05

Plan 2026-12-05-admin-l5-roles (approved by the owner, 05/12/2026). A new table and a nullable column; `users.role` gains
the value `staff` (a String column, nothing to alter). The two sample roles are added at start-up, not here, so a new
database made with create_all gets them too (services/permissions.ensure_roles).
"""
from alembic import op
import sqlalchemy as sa

revision = '0023'
down_revision = '0022'
branch_labels = None
depends_on = None

def upgrade():
    inspector = sa.inspect(op.get_bind())
    if 'staff_roles' not in set(inspector.get_table_names()):
        op.create_table(
            'staff_roles',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('name', sa.String(80), nullable=False, unique=True),
            sa.Column('permissions', sa.Text, nullable=False),
            sa.Column('created_at', sa.DateTime, nullable=False))
    if 'staff_role_id' not in {c['name'] for c in inspector.get_columns('users')}:
        # Raw SQL so the foreign key comes with the column on SQLite too (batch mode would rebuild the users table).
        op.execute('ALTER TABLE users ADD COLUMN staff_role_id INTEGER REFERENCES staff_roles(id) ON DELETE SET NULL')
    op.execute('CREATE INDEX IF NOT EXISTS ix_users_staff_role_id ON users (staff_role_id)')

def downgrade():
    pass
