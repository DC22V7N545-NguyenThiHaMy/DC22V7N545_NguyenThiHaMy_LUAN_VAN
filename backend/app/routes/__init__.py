"""HTTP layer: decorators, input validation (app/schemas) and access checks (current_user / admin_user), then a call
into app/services. auth.py is /api/auth, shop/ the public /api, admin/ /api/admin (one module per admin group) and
pages.py the page addresses that return the React shell."""
