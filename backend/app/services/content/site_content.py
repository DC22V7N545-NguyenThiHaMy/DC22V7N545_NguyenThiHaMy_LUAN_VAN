"""The words and pictures of the shop the owner can edit (plan 2026-12-05-admin-l4-site-content, #22): the running strip,
the campaign banner, the footer's policy links and, since plan 2026-12-05-admin-l6-suppliers-menu-pages, the header
menu's own links and the two picture cards of its "Sản phẩm" menu. Kept in `settings` under one key; the layout of the
home page and of the menus (Trang chủ, Sản phẩm, Bộ sưu tập, the category columns, the phone menu) is the owner's design
and is not edited here. The defaults are app/services/content/site_content_default.json, the same
file the shop's React code imports, so there is one copy of what the site shows before anything is saved."""
import json
from pathlib import Path

from app.models import Setting

KEY = 'site_content'
DEFAULT_FILE = Path(__file__).with_name('site_content_default.json')


def default():
    return json.loads(DEFAULT_FILE.read_text(encoding='utf-8'))


def read(db):
    """What the shop shows: what the admin saved, part by part, or the default for a part never saved."""
    setting = db.get(Setting, KEY)
    saved = json.loads(setting.value) if setting else {}
    return {**default(), **{key: value for key, value in saved.items() if key in ('ticker', 'slides', 'footer_policies', 'menu')}}


def save(db, content):
    """Store a checked SiteContentIn as plain data; the caller commits."""
    setting = db.get(Setting, KEY) or Setting(key=KEY)
    setting.value = json.dumps(content, ensure_ascii=False)
    db.add(setting)
    return content


def reset(db):
    setting = db.get(Setting, KEY)
    if setting: db.delete(setting)
    return default()


def images(db):
    """The banner pictures in use (for the media library)."""
    return [slide['image'] for slide in read(db)['slides']]
