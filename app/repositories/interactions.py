from sqlalchemy import func, or_, select

from app.models import Interaction, RecEvent, User


def admin_ids():
    return select(User.id).where(User.role == 'admin')


def shopper_only(statement):
    return statement.where(Interaction.user_id.not_in(admin_ids()))


def public_rec_events(statement):
    return statement.where(or_(RecEvent.user_id.is_(None), RecEvent.user_id.not_in(admin_ids())))


def interaction_version(db):
    columns = select(func.count(Interaction.id), func.max(Interaction.id), func.max(Interaction.created_at),
                     func.sum(Interaction.interaction_weight))
    return tuple(db.execute(shopper_only(columns)).one())
