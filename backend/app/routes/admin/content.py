"""Admin API, group "Nội dung website" (/api/admin, admin session required; each route declares its permission group)."""
from fastapi import APIRouter, Depends, Query
from app.core.database import get_db
from app.schemas import ArticleCategoryIn, ArticleIn, SiteContentIn, StaticPageIn
from app.services.accounts.auth import admin_user
from app.services.accounts.permissions import allow
from app.services.admin import content as content_service

router = APIRouter(prefix='/api/admin', dependencies=[Depends(admin_user)])

@router.get('/media', dependencies=allow('noi-dung'))
def media_library(db=Depends(get_db)):
    """#25: the uploaded pictures and where each is used."""
    from app.services.catalog import media
    return media.library(db)

@router.delete('/media', dependencies=allow('noi-dung'))
def delete_media(path: str = Query(max_length=300), db=Depends(get_db), user=Depends(admin_user)):
    """#25: delete one uploaded picture nothing uses; the server checks again."""
    return content_service.delete_media(path=path, db=db, user=user)

# Site content and articles (plan 2026-12-05-admin-l4-site-content, #22 and #23); the audit area is `content`.
@router.get('/site-content', dependencies=allow('noi-dung'))
def site_content(db=Depends(get_db)):
    return content_service.site_content(db=db)

@router.put('/site-content', dependencies=allow('noi-dung'))
def save_site_content(payload: SiteContentIn, db=Depends(get_db), user=Depends(admin_user)):
    return content_service.save_site_content(payload=payload, db=db, user=user)

@router.post('/site-content/reset', dependencies=allow('noi-dung'))
def reset_site_content(db=Depends(get_db), user=Depends(admin_user)):
    return content_service.reset_site_content(db=db, user=user)

@router.get('/articles', dependencies=allow('noi-dung'))
def articles(db=Depends(get_db)):
    """Every article, drafts too, newest change first."""
    return content_service.articles(db=db)

@router.post('/articles', dependencies=allow('noi-dung'), status_code=201)
def create_article(payload: ArticleIn, db=Depends(get_db), user=Depends(admin_user)):
    """A new article starts as a draft; the shop does not see it until it is published."""
    return content_service.create_article(payload=payload, db=db, user=user)

@router.put('/articles/{article_id}', dependencies=allow('noi-dung'))
def edit_article(article_id: int, payload: ArticleIn, db=Depends(get_db), user=Depends(admin_user)):
    return content_service.edit_article(article_id=article_id, payload=payload, db=db, user=user)

@router.post('/articles/{article_id}/{action}', dependencies=allow('noi-dung'))
def publish_article(article_id: int, action: str, db=Depends(get_db), user=Depends(admin_user)):
    """publish: on the shop (the first publication date is kept); unpublish: back to draft, gone from the shop."""
    return content_service.publish_article(article_id=article_id, action=action, db=db, user=user)

@router.delete('/articles/{article_id}', dependencies=allow('noi-dung'))
def delete_article(article_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """The article goes; its cover picture stays (an uploaded one shows in Thư viện media)."""
    return content_service.delete_article(article_id=article_id, db=db, user=user)

@router.put('/article-categories', dependencies=allow('noi-dung'))
def rename_article_category(payload: ArticleCategoryIn, db=Depends(get_db), user=Depends(admin_user)):
    """Rename a journal topic on every article that has it (topics are the articles' own `category` text)."""
    return content_service.rename_article_category(payload=payload, db=db, user=user)

# ---- Information pages (#24, same plan); the audit area is `content`. ----
@router.get('/pages', dependencies=allow('noi-dung'))
def static_pages(db=Depends(get_db)):
    from app.services.content.pages import admin_list
    return admin_list(db)

@router.post('/pages', dependencies=allow('noi-dung'), status_code=201)
def create_static_page(payload: StaticPageIn, db=Depends(get_db), user=Depends(admin_user)):
    """A new page starts as a draft; the shop does not show it until it is published."""
    return content_service.create_static_page(payload=payload, db=db, user=user)

@router.put('/pages/{slug}', dependencies=allow('noi-dung'))
def save_static_page(slug: str, payload: StaticPageIn, db=Depends(get_db), user=Depends(admin_user)):
    return content_service.save_static_page(slug=slug, payload=payload, db=db, user=user)

@router.post('/pages/{slug}/{action}', dependencies=allow('noi-dung'))
def publish_static_page(slug: str, action: str, db=Depends(get_db), user=Depends(admin_user)):
    """publish: on the shop at /thong-tin/<slug>; unpublish: back to draft. Pages of the admin's own only."""
    return content_service.publish_static_page(slug=slug, action=action, db=db, user=user)

@router.delete('/pages/{slug}', dependencies=allow('noi-dung'))
def delete_static_page(slug: str, db=Depends(get_db), user=Depends(admin_user)):
    """A shipped page goes back to its original; a page of the admin's own is deleted."""
    return content_service.delete_static_page(slug=slug, db=db, user=user)
