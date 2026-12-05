"""Staff roles and admin permissions (plan 2026-12-05-admin-l5-roles, #26).

One permission per admin sidebar group (owner, 05/12/2026), listed once in `admin_permissions.json`, which the React
sidebar reads too. `admin` has every permission; `staff` has those of their staff role (none without one); a shopper none.

Every route under /api/admin declares who may call it with `dependencies=allow(...)` (routes/admin.py). The router's own
gate (`gate`) lets an admin through anywhere, but refuses staff on a route that declares nothing, so a route someone forgot
to mark is admin-only rather than open; `tests/test_architecture.py` fails on such a route anyway. The browser hides what
a staff member may not use, but the server is what refuses (403).
"""
import json
from pathlib import Path

from fastapi import Depends, HTTPException, Request
from sqlalchemy import func, select

from app.models import Setting, StaffRole, User
from app.services.auth import current_user

PERMISSIONS = json.loads((Path(__file__).with_name('admin_permissions.json')).read_text(encoding='utf-8'))
KEYS = [p['key'] for p in PERMISSIONS]
LABELS = {p['key']: p['label'] for p in PERMISSIONS}
# The two sample roles of the plan, added once (a settings flag remembers it, so deleting them is final).
SAMPLE_ROLES = [('Nhân viên kho', ['san-pham']), ('Chăm sóc khách hàng', ['ban-hang', 'khach-hang'])]
SEEDED = 'staff_roles_seeded'
DENIED = 'Bạn không có quyền dùng chức năng này.'

def role_keys(role):
    """The known permission keys of a staff role, in the sidebar's order."""
    if not role: return []
    try: found = set(json.loads(role.permissions or '[]'))
    except ValueError: found = set()
    return [k for k in KEYS if k in found]

def permissions_of(user):
    if user is None: return []
    if user.role == 'admin': return list(KEYS)
    if user.role == 'staff': return role_keys(user.staff_role)
    return []

def staff_user(user=Depends(current_user)):
    """An admin or a staff member; what they may do is checked per route."""
    if user.role not in ('admin', 'staff'):
        raise HTTPException(403, 'Chỉ quản trị viên hoặc nhân viên được sử dụng chức năng này.')
    return user

def require(*keys):
    """A dependency: the caller holds at least one of `keys` (an admin holds all). Marked so the router gate and the
    architecture test can see that the route declared its permission."""
    unknown = set(keys) - set(KEYS)
    if not keys or unknown: raise ValueError(f'unknown permission {unknown or keys}')
    def check(user=Depends(staff_user)):
        if user.role == 'admin' or set(keys) & set(permissions_of(user)): return user
        raise HTTPException(403, DENIED)
    check.permission_keys = keys
    return check

def allow(*keys):
    """`dependencies=allow('ban-hang')` on a route decorator."""
    return [Depends(require(*keys))]

def declared(route):
    """The permission keys a route declared, or None."""
    for dependency in getattr(route, 'dependencies', None) or []:
        keys = getattr(dependency.dependency, 'permission_keys', None)
        if keys: return keys
    return None

def gate(request: Request, user=Depends(staff_user)):
    """The admin router's own dependency: staff only reach routes that declared a permission (default deny)."""
    if user.role != 'admin' and not declared(request.scope.get('route')):
        raise HTTPException(403, DENIED)
    return user

def holders(db, key):
    """Ids of the admins and of the staff whose role holds `key` (e.g. who gets the contact form's messages)."""
    staff = [u for u in db.scalars(select(User).where(User.role == 'staff').order_by(User.id)) if key in permissions_of(u)]
    return [*db.scalars(select(User.id).where(User.role == 'admin').order_by(User.id)), *[u.id for u in staff]]

def ensure_roles(db):
    """Add the sample roles once, the first time the shop starts with this version (never any staff account)."""
    if db.get(Setting, SEEDED): return
    if not db.scalar(select(func.count(StaffRole.id))):
        for name, keys in SAMPLE_ROLES: db.add(StaffRole(name=name, permissions=json.dumps(keys)))
    db.add(Setting(key=SEEDED, value='1'))
    db.commit()

def serialize_role(role, members=0):
    return {'id': role.id, 'name': role.name, 'permissions': role_keys(role), 'members': members, 'created_at': role.created_at.isoformat()}

def check_account_change(db, actor, account, role, staff_role_id):
    """May `actor` give `account` (None: a new account) the role `role` with the staff role `staff_role_id`? Returns the
    StaffRole to set (None unless `role` is staff). Rules (plan 2026-12-05-admin-l5-roles):
    - customers' accounts need Khách hàng or Hệ thống; staff and admin accounts need Hệ thống;
    - only an admin makes or changes an admin, or hands out a staff role holding Hệ thống;
    - nobody changes their own role or staff role here."""
    mine = set(permissions_of(actor))
    old = account.role if account else 'user'
    if 'staff' in (old, role) or 'admin' in (old, role):
        if 'he-thong' not in mine: raise HTTPException(403, 'Chỉ người có quyền Hệ thống được quản lý tài khoản nhân viên và quản trị.')
    elif not mine & {'khach-hang', 'he-thong'}:
        raise HTTPException(403, DENIED)
    if 'admin' in (old, role) and actor.role != 'admin':
        raise HTTPException(403, 'Chỉ quản trị viên được tạo, sửa hoặc nâng quyền quản trị.')
    target = None
    if role == 'staff' and staff_role_id is not None:
        target = db.get(StaffRole, staff_role_id)
        if not target: raise HTTPException(422, 'Không tìm thấy vai trò nhân viên.')
    for staff_role in (target, account.staff_role if account and old == 'staff' else None):
        if staff_role and 'he-thong' in role_keys(staff_role) and actor.role != 'admin':
            raise HTTPException(403, 'Chỉ quản trị viên được gán hoặc đổi vai trò có quyền Hệ thống.')
    # An admin's own demotion is refused with its own message by admin_ops.check_role_change.
    if account and account.id == actor.id and actor.role != 'admin' and (role != old or (role == 'staff' and (target.id if target else None) != account.staff_role_id)):
        raise HTTPException(403, 'Bạn không thể tự đổi vai trò hoặc quyền của chính mình.')
    return target
