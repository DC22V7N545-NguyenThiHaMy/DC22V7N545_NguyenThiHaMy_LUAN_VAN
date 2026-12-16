"""The admin JSON API under /api/admin: one module per admin group (the sidebar's groups), every route behind
admin_user and declaring its permission group. ROUTERS is the order app/main.py includes them in."""
from app.routes.admin import ai, content, customers, dashboard, inventory, marketing, products, sales, statistics, system

ROUTERS = [dashboard.router, products.router, inventory.router, sales.router, customers.router, marketing.router, ai.router,
           content.router, statistics.router, system.router]
