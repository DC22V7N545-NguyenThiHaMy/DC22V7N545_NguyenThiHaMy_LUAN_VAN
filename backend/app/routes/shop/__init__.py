"""The public JSON API under /api, one module per area. ROUTERS is the order app/main.py includes them in."""
from app.routes.shop import account, assistant, cart, catalog, orders, recommendations

ROUTERS = [catalog.router, account.router, recommendations.router, cart.router, orders.router, assistant.router]
