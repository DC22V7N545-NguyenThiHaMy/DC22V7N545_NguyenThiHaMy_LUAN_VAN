from datetime import timedelta
from sqlalchemy import select
from app.models import Interaction, now

WEIGHTS = {'view': 1.0, 'favorite': 3.0, 'cart': 4.0, 'purchase': 5.0}

def automated(request):
    """True when the browser declares itself automated (navigator.webdriver, sent as X-Automation: 1 by the React client).
    Test tools such as Playwright do this, so UI checks do not feed views into CF training or clicks into the A/B numbers.
    A bot that hides itself is not caught: this keeps honest automation out, it is not bot protection."""
    return request is not None and request.headers.get('x-automation') == '1'

def record(db, user, product_id, kind):
    if user.role == 'admin':
        return
    user_id = user.id
    # Debounce refreshes/repeated actions without suppressing separate purchases.
    if kind != 'purchase':
        recent = db.scalar(select(Interaction.id).where(Interaction.user_id == user_id, Interaction.product_id == product_id,
                Interaction.interaction_type == kind, Interaction.created_at > now() - timedelta(minutes=30)))
        if recent:
            return
    db.add(Interaction(user_id=user_id, product_id=product_id, interaction_type=kind, interaction_weight=WEIGHTS[kind]))
