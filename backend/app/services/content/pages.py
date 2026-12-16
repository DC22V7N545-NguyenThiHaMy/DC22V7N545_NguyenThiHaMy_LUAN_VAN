"""Information pages /thong-tin/<slug> (#24, plan 2026-12-05-admin-l6-suppliers-menu-pages): the one place that says what
a page shows, for the shop (/api/info) and the shop assistant alike.

- The pages the shop ships with are services/content/help_content.py. Four of them the admin may rewrite: a row in
  `static_pages` is the rewritten copy, shown in place of the original (whose designed layout then gives way to plain
  sections); deleting the row brings the original back. Such a copy is always on show.
- `ve-chung-toi` and `lien-he` open the designed pages /gioi-thieu and /lien-he and are not edited here.
- Any other slug is a page of the admin's own: a draft until published.
"""
import json

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models import StaticPage
from app.services.content.help_content import INFO_PAGES
from app.services.catalog.search import slugify

DESIGNED = {'ve-chung-toi': '/gioi-thieu', 'lien-he': '/lien-he'}
EDITABLE = tuple(slug for slug in INFO_PAGES if slug not in DESIGNED)


def sections_of(page):
    return json.loads(page.sections or '[]')


def plain_text(intro, sections):
    """The page as running text, for the assistant: the opening paragraph and each section's text."""
    return ' '.join([intro, *(text for _, text in sections)])


def info(db, slug):
    """What /thong-tin/<slug> shows: the rewritten copy or published page, else the shipped page, else None."""
    page = db.scalar(select(StaticPage).where(StaticPage.slug == slug))
    if page and slug not in DESIGNED and (slug in INFO_PAGES or page.status == 'published'):
        sections = sections_of(page)
        return {'title': page.title, 'content': plain_text(page.intro, sections), 'intro': page.intro, 'sections': sections, 'edited': True}
    if slug in INFO_PAGES:
        title, content = INFO_PAGES[slug]
        return {'title': title, 'content': content, 'edited': False}
    return None


def _row(page, kind, status):
    return {'slug': page.slug, 'title': page.title, 'kind': kind, 'status': status, 'href': f'/thong-tin/{page.slug}', 'intro': page.intro,
            'sections': sections_of(page), 'updated_at': page.updated_at.isoformat(), 'updated_by_name': page.updated_by_name}


def admin_list(db):
    """The shipped pages in their order (designed, original or rewritten), then the admin's own pages, newest change first."""
    rows = {p.slug: p for p in db.scalars(select(StaticPage).order_by(StaticPage.updated_at.desc(), StaticPage.id.desc()))}
    out = []
    for slug, (title, content) in INFO_PAGES.items():
        if slug in DESIGNED:
            out.append({'slug': slug, 'title': title, 'kind': 'designed', 'status': 'designed', 'href': DESIGNED[slug], 'intro': content,
                        'sections': [], 'updated_at': None, 'updated_by_name': ''})
        elif slug in rows:
            out.append(_row(rows[slug], 'built_in', 'edited'))
        else:
            out.append({'slug': slug, 'title': title, 'kind': 'built_in', 'status': 'original', 'href': f'/thong-tin/{slug}', 'intro': content,
                        'sections': [], 'updated_at': None, 'updated_by_name': ''})
    out += [_row(page, 'custom', page.status) for slug, page in rows.items() if slug not in INFO_PAGES]
    return out


def one(db, slug):
    item = next((p for p in admin_list(db) if p['slug'] == slug), None)
    if not item:
        raise HTTPException(404, 'Không tìm thấy trang.')
    return item


def _apply(page, payload, user):
    page.title = payload.title
    page.intro = payload.intro
    page.sections = json.dumps([[s.heading.strip(), s.text.strip()] for s in payload.sections], ensure_ascii=False)
    page.updated_by_name = user.full_name


def _custom(db, slug):
    page = db.scalar(select(StaticPage).where(StaticPage.slug == slug))
    if not page or slug in INFO_PAGES:
        raise HTTPException(404, 'Không tìm thấy trang tự tạo này.')
    return page


def create(db, payload, user):
    """A page of the admin's own, as a draft. A typed slug that is taken is refused; one made from the title gets -2, -3…"""
    def taken(slug):
        return slug in INFO_PAGES or db.scalar(select(StaticPage.id).where(StaticPage.slug == slug))
    if payload.slug:
        if taken(payload.slug):
            raise HTTPException(409, 'Đường dẫn này đã có trang khác dùng. Chọn đường dẫn khác.')
        slug = payload.slug
    else:
        base = slugify(payload.title, 'trang')
        slug, n = base, 2
        while taken(slug):
            slug, n = f'{base}-{n}', n + 1
    page = StaticPage(slug=slug, status='draft')
    _apply(page, payload, user)
    db.add(page)
    # Two pages made from the same title at the same moment: the unique slug refuses the second.
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Đường dẫn này vừa có trang khác dùng. Lưu lại lần nữa.')
    return page


def save(db, slug, payload, user):
    """Rewrite a shipped page (its copy is on show at once) or edit a page of the admin's own. Returns (page, created)."""
    if slug in DESIGNED:
        raise HTTPException(409, 'Trang này có thiết kế riêng và không sửa ở đây.')
    page = db.scalar(select(StaticPage).where(StaticPage.slug == slug))
    created = False
    if not page:
        if slug not in INFO_PAGES:
            raise HTTPException(404, 'Không tìm thấy trang.')
        page, created = StaticPage(slug=slug, status='published'), True
        db.add(page)
    _apply(page, payload, user)
    db.flush()
    return page, created


def remove(db, slug):
    """A shipped page goes back to its original; a page of the admin's own is deleted. Returns the title, for the log."""
    page = db.scalar(select(StaticPage).where(StaticPage.slug == slug))
    if not page or slug in DESIGNED:
        raise HTTPException(404, 'Trang này đang là bản gốc.' if slug in INFO_PAGES else 'Không tìm thấy trang.')
    title = page.title
    db.delete(page)
    return title


def set_published(db, slug, on):
    if slug in INFO_PAGES:
        raise HTTPException(409, 'Trang có sẵn của cửa hàng luôn được hiển thị.')
    page = _custom(db, slug)
    page.status = 'published' if on else 'draft'
    return page
