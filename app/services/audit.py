"""Admin audit log: who changed a research setting (Hybrid α, behaviour model, A/B test) or started an AI task, when,
and from what to what. Kept as JSON in the settings table (key "audit_log", oldest first, at most 200 entries), so no
schema change is needed. The caller commits."""
import json
from app.models import Setting, now

KEY = 'audit_log'
LIMIT = 200

def entries(db):
    setting = db.get(Setting, KEY)
    return json.loads(setting.value) if setting else []

def record(db, user, area, summary, before=None, after=None, **extra):
    log = entries(db)
    entry = {'id': (log[-1]['id'] + 1) if log else 1, 'at': now().isoformat(), 'by': user.full_name if user else 'Hệ thống',
             'area': area, 'summary': summary, 'before': before, 'after': after, **extra}
    setting = db.get(Setting, KEY) or Setting(key=KEY)
    setting.value = json.dumps((log + [entry])[-LIMIT:], ensure_ascii=False)
    db.add(setting)
    return entry

def changes(before, after, prefix=''):
    """Readable list of what differs between two settings dicts, e.g. "engine: collaborative → als"."""
    out = []
    for key in sorted(set(before) | set(after)):
        a, b = before.get(key), after.get(key)
        if isinstance(a, dict) and isinstance(b, dict):
            out += changes(a, b, f'{prefix}{key}.')
        elif a != b:
            out.append(f'{prefix}{key}: {a} → {b}')
    return out
