"""The layering in .claude/rules/architecture.md: routes call services/repositories/ai, never the other way round."""
import re
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / 'app'
ROUTE_IMPORT = re.compile(r'^\s*(from|import)\s+app\.routes\b', re.MULTILINE)
SERVICE_IMPORT = re.compile(r'^\s*(from|import)\s+app\.services\b', re.MULTILINE)


def test_lower_layers_never_import_routes():
    offenders = [f'{path.relative_to(APP.parent)}:{text[:match.start()].count(chr(10)) + 1}'
                 for layer in ('core', 'services', 'repositories', 'ai', 'models', 'schemas')
                 for path in sorted((APP / layer).rglob('*.py'))
                 for text in [path.read_text(encoding='utf-8')]
                 for match in ROUTE_IMPORT.finditer(text)]
    assert offenders == [], 'Lớp dưới import ngược lên routes: ' + ', '.join(offenders)
    # app/core is infrastructure (settings, database, migrations, mail, Excel): every layer uses it, it uses no service.
    core = [f'{path.relative_to(APP.parent)}:{text[:match.start()].count(chr(10)) + 1}'
            for path in sorted((APP / 'core').rglob('*.py'))
            for text in [path.read_text(encoding='utf-8')]
            for match in SERVICE_IMPORT.finditer(text)]
    assert core == [], 'app/core import services: ' + ', '.join(core)


def test_every_admin_route_requires_an_administrator_and_declares_its_group():
    """Cover the admin router and any admin endpoints in the public routers."""
    from fastapi.routing import APIRoute
    from app.routes import admin, api, auth, storefront
    from app.services.accounts.auth import admin_user
    from app.services.accounts.permissions import KEYS, declared
    # The routers themselves: FastAPI 0.159 wraps included routers, so app.routes does not list their routes.
    routes = [r for router in (admin.router, api.router, auth.router, storefront.router) for r in router.routes
              if isinstance(r, APIRoute) and r.path.startswith('/api/admin')]
    assert len(routes) > 90
    def dependencies(node):
        return {node.call}.union(*(dependencies(child) for child in node.dependencies))

    assert all(admin_user in dependencies(r.dependant) for r in routes)
    missing = [f'{sorted(r.methods)} {r.path}' for r in routes if not declared(r)]
    assert not missing, missing
    assert all(set(declared(r)) <= set(KEYS) for r in routes)
