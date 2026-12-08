"""Store short-lived OAuth handoffs between the browser and Android WebView."""
from alembic import op
import sqlalchemy as sa

revision = '0034'
down_revision = '0033'
branch_labels = None
depends_on = None


def upgrade():
    if sa.inspect(op.get_bind()).has_table('mobile_oauth'):
        return
    op.create_table(
        'mobile_oauth',
        sa.Column('launch_hash', sa.String(64), primary_key=True),
        sa.Column('device_hash', sa.String(64), nullable=False, unique=True),
        sa.Column('state_hash', sa.String(64), unique=True),
        sa.Column('provider', sa.String(16), nullable=False),
        sa.Column('return_to', sa.Text()),
        sa.Column('started', sa.Boolean(), nullable=False),
        sa.Column('result', sa.String(32)),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL')),
        sa.Column('expires_at', sa.DateTime(), nullable=False),
    )
    op.create_index('ix_mobile_oauth_expires_at', 'mobile_oauth', ['expires_at'])


def downgrade():
    pass
