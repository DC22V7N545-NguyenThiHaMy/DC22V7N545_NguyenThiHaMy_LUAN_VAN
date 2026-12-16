"""What the admin routes of group "Nội dung website" do (app/routes/admin/content.py): reads, writes and checks behind each endpoint."""
from fastapi import HTTPException
from sqlalchemy import select
from app.models import now
from app.schemas import ArticleCategoryIn, ArticleIn, SiteContentIn, StaticPageIn
from app.services.accounts import audit


def delete_media(path: str, db, user):
    from app.services.catalog import media
    media.remove_unused(db, path)
    audit.record(db, user, 'media', f'Xóa ảnh chưa dùng {path}')
    db.commit()
    return {'ok': True}

def site_content(db):
    from app.services.content.site_content import read
    return read(db)

def save_site_content(payload: SiteContentIn, db, user):
    from app.services.content import site_content
    before = site_content.read(db)
    content = payload.model_dump()
    # An older page sends no menu: the saved one stays (plan 2026-12-05-admin-l6-suppliers-menu-pages).
    if content['menu'] is None: content['menu'] = before['menu']
    after = site_content.save(db, content)
    parts = [label for key, label in [('ticker', 'dải thông báo'), ('slides', 'banner'), ('footer_policies', 'link chính sách ở footer'), ('menu', 'menu')] if before[key] != after[key]]
    if parts:
        audit.record(db, user, 'content', 'Sửa ' + ', '.join(parts), {k: before[k] for k in after if before[k] != after[k]}, {k: after[k] for k in after if before[k] != after[k]})
    db.commit()
    return after

def reset_site_content(db, user):
    from app.services.content import site_content
    before = site_content.read(db)
    after = site_content.reset(db)
    if before != after:
        audit.record(db, user, 'content', 'Đưa dải thông báo, banner, menu và footer về nội dung mặc định', before, after)
    db.commit()
    return after

def article_or_404(db, article_id):
    from app.models import Article
    article = db.get(Article, article_id)
    if not article: raise HTTPException(404, 'Không tìm thấy bài viết.')
    return article

def articles(db):
    from app.models import Article
    from app.services.content.articles import serialize_admin
    return [serialize_admin(a) for a in db.scalars(select(Article).order_by(Article.updated_at.desc(), Article.id.desc()))]

def create_article(payload: ArticleIn, db, user):
    from app.models import Article
    from app.services.content.articles import apply, serialize_admin
    article = Article(status='draft', created_by_name=user.full_name)
    apply(db, article, payload)
    db.add(article); db.flush()
    audit.record(db, user, 'content', f'Viết bài “{article.title}” (nháp)', None, {'slug': article.slug})
    db.commit()
    return serialize_admin(article)

def edit_article(article_id: int, payload: ArticleIn, db, user):
    from app.services.content.articles import apply, serialize_admin
    article = article_or_404(db, article_id)
    before = serialize_admin(article)
    apply(db, article, payload)
    db.flush()
    after = serialize_admin(article)
    changed = [k for k in ['slug', 'title', 'category', 'image', 'minutes', 'intro', 'sections', 'cta', 'href'] if before[k] != after[k]]
    if changed:
        audit.record(db, user, 'content', f'Sửa bài “{article.title}”', {k: before[k] for k in changed}, {k: after[k] for k in changed})
    db.commit()
    return after

def publish_article(article_id: int, action: str, db, user):
    from app.services.content.articles import serialize_admin
    if action not in ('publish', 'unpublish'): raise HTTPException(404, 'Không có thao tác này.')
    article = article_or_404(db, article_id)
    status = 'published' if action == 'publish' else 'draft'
    if article.status != status:
        article.status = status
        if status == 'published' and not article.published_at: article.published_at = now()
        audit.record(db, user, 'content', f"{'Đăng' if status == 'published' else 'Gỡ'} bài “{article.title}”", None, {'status': status})
    db.commit()
    return serialize_admin(article)

def delete_article(article_id: int, db, user):
    article = article_or_404(db, article_id)
    audit.record(db, user, 'content', f'Xóa bài “{article.title}”', {'slug': article.slug, 'status': article.status}, None)
    db.delete(article); db.commit()
    return {'ok': True}

def rename_article_category(payload: ArticleCategoryIn, db, user):
    from app.models import Article
    old, new = ' '.join(payload.name.split()), ' '.join(payload.new_name.split())
    items = list(db.scalars(select(Article).where(Article.category == old).order_by(Article.id)))
    if not items: raise HTTPException(404, 'Không có bài viết nào thuộc chuyên mục này.')
    for item in items: item.category = new
    audit.record(db, user, 'content', f'Đổi tên chuyên mục “{old}” thành “{new}” ({len(items)} bài)', {'category': old}, {'category': new})
    db.commit()
    return {'renamed': len(items), 'category': new}

def create_static_page(payload: StaticPageIn, db, user):
    from app.services.content import pages
    page = pages.create(db, payload, user)
    audit.record(db, user, 'content', f'Viết trang “{page.title}” (nháp)', None, {'slug': page.slug})
    db.commit()
    return pages.one(db, page.slug)

def save_static_page(slug: str, payload: StaticPageIn, db, user):
    from app.services.content import pages
    before = pages.one(db, slug)
    page, created = pages.save(db, slug, payload, user)
    after = pages.one(db, slug)
    changed = [k for k in ('title', 'intro', 'sections') if before[k] != after[k]]
    if created or changed:
        audit.record(db, user, 'content', f'Sửa trang “{page.title}”' + (' (thay bản gốc)' if created else ''),
                     {k: before[k] for k in changed}, {k: after[k] for k in changed})
    db.commit()
    return after

def publish_static_page(slug: str, action: str, db, user):
    from app.services.content import pages
    if action not in ('publish', 'unpublish'): raise HTTPException(404, 'Không có thao tác này.')
    before = pages.one(db, slug)['status']
    page = pages.set_published(db, slug, action == 'publish')
    if page.status != before:
        audit.record(db, user, 'content', f"{'Đăng' if page.status == 'published' else 'Gỡ'} trang “{page.title}”", {'status': before}, {'status': page.status})
    db.commit()
    return pages.one(db, slug)

def delete_static_page(slug: str, db, user):
    from app.services.content import pages
    from app.services.content.help_content import INFO_PAGES
    title = pages.remove(db, slug)
    audit.record(db, user, 'content', f'Đưa trang “{title}” về bản gốc' if slug in INFO_PAGES else f'Xóa trang “{title}”', {'slug': slug}, None)
    db.commit()
    return pages.one(db, slug) if slug in INFO_PAGES else {'ok': True}
