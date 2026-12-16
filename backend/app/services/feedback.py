"""Shopper feedback on recommendations.

"Không quan tâm" on a recommendation card is logged as a rec_events row (event "dismiss"); "Hoàn tác" logs "restore".
The latest of the two decides, so a design stays out of that shopper's personal lists until it is restored. Signed-in
shoppers are matched by account, guests by their per-browser visitor id. Dismissals are not used as training data.
"""
from sqlalchemy import select
from app.models import RecEvent

FEEDBACK_EVENTS = ('dismiss', 'restore')

def hidden_products(db, user_id=None, visitor=None):
    if not user_id and not visitor:
        return set()
    query = select(RecEvent.product_id, RecEvent.event).where(RecEvent.event.in_(FEEDBACK_EVENTS))
    query = query.where(RecEvent.user_id == user_id) if user_id else query.where(RecEvent.visitor == visitor, RecEvent.user_id.is_(None))
    state = {}
    for product_id, event in db.execute(query.order_by(RecEvent.id)):
        state[product_id] = event == 'dismiss'
    return {product_id for product_id, hidden in state.items() if hidden}
