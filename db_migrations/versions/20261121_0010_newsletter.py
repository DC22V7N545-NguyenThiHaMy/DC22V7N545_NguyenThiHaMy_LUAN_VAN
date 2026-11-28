"""Newsletter sign-ups: newsletter_subscribers.

Revision ID: 0010
Revises: 0009
Create Date: 2026-11-21

Additive only. upgrade_database() runs create_all before Alembic, so the table usually exists already; it is created here
only when missing (the same columns and index as app.models.NewsletterSubscriber).
"""
from alembic import op
import sqlalchemy as sa

revision = '0010'
down_revision = '0009'
branch_labels = None
depends_on = None

def upgrade():
    if 'newsletter_subscribers' in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        'newsletter_subscribers',
        sa.Column('id', sa.Integer, primary_key=True),
        sa.Column('email', sa.String(200), nullable=False),
        sa.Column('user_id', sa.Integer, sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime, nullable=False),
    )
    op.create_index('ix_newsletter_subscribers_email', 'newsletter_subscribers', ['email'], unique=True)

def downgrade():
    op.drop_table('newsletter_subscribers')
