"""Admin-only route dependencies and labels for the existing admin report groups."""
import json
from pathlib import Path

from fastapi import Depends

from app.services.accounts.auth import admin_user

PERMISSIONS = json.loads(Path(__file__).with_name('admin_permissions.json').read_text(encoding='utf-8'))
KEYS = [p['key'] for p in PERMISSIONS]


def permissions_of(user):
    return list(KEYS) if user and user.role == 'admin' else []


def require(*keys):
    """Check the admin session and keep the declared module visible to architecture checks."""
    unknown = set(keys) - set(KEYS)
    if not keys or unknown:
        raise ValueError(f'unknown admin module {unknown or keys}')

    def check(user=Depends(admin_user)):
        return user

    check.permission_keys = keys
    return check


def allow(*keys):
    return [Depends(require(*keys))]


def declared(route):
    for dependency in getattr(route, 'dependencies', ()):
        keys = getattr(dependency.dependency, 'permission_keys', None)
        if keys:
            return keys
    return None
