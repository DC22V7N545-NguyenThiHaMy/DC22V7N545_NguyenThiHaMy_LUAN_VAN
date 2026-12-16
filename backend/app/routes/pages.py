"""The shop's pages and picture thumbnails, outside the JSON API. Every page address returns the React shell
(react.html), or the original script-based page when there is no build or FRONTEND=legacy; an unknown address opened
in a browser gets the shop's own "lost" page with status 404 (lost_page, registered in app/main.py)."""
from fastapi import APIRouter, Request
from fastapi.exception_handlers import http_exception_handler
from fastapi.templating import Jinja2Templates
from starlette.exceptions import HTTPException as StarletteHTTPException
from app.core.config import ROOT, settings

router = APIRouter()
templates = Jinja2Templates(directory=ROOT / 'app/templates')

@router.get('/thumb/{width}/{folder}/{name}', include_in_schema=False)
def thumb(width: int, folder: str, name: str, request: Request):
    """A smaller WebP of a product photo or an outfit cut-out (app/services/catalog/thumbnails.py), for <Img>'s srcset. Like the
    photos it revalidates by ETag (no-cache), so a replaced photo shows at once."""
    from fastapi.responses import FileResponse, Response
    from app.services.catalog.thumbnails import WIDTHS, source_for, thumbnail
    source = source_for(folder, name) if width in WIDTHS else None
    if source is None:
        raise StarletteHTTPException(404, 'Không tìm thấy ảnh.')
    path = thumbnail(source, folder, width)
    stat = path.stat()
    headers = {'ETag': f'"{stat.st_mtime_ns:x}-{stat.st_size:x}"', 'Cache-Control': 'no-cache'}
    if request.headers.get('if-none-match') == headers['ETag']:
        return Response(status_code=304, headers=headers)
    return FileResponse(path, media_type='image/webp', headers=headers)

@router.get('/')
@router.get('/san-pham')
@router.get('/san-pham/{product_id}')
@router.get('/danh-rieng-cho-ban')
@router.get('/yeu-thich')
@router.get('/gio-hang')
@router.get('/thanh-toan')
@router.get('/tai-khoan')
@router.get('/don-hang')
@router.get('/doi-tra')
@router.get('/diem-thuong')
@router.get('/thong-bao')
@router.get('/so-sanh')
@router.get('/phoi-do')
@router.get('/tim-bang-anh')
@router.get('/quan-tri')
@router.get('/quan-tri/{section}')
@router.get('/quan-tri/san-pham/moi')            # the add-a-design page (02/12/2026)
@router.get('/quan-tri/san-pham/{product_id}/sua')  # the edit-a-design page
@router.get('/thong-tin/{slug}')
@router.get('/gioi-thieu')
@router.get('/lien-he')
@router.get('/cam-hung')
@router.get('/cam-hung/{slug}')
@router.get('/bo-suu-tap')
@router.get('/bo-suu-tap/{slug}')
def page(request: Request, status_code: int = 200):
    # The React build is preferred; without a build (or with FRONTEND=legacy) the original script-based UI is served.
    bundle = ROOT / 'app/static/dist/app.js'
    if settings.frontend == 'react' and bundle.is_file():
        # One version for the bundle and the stylesheets, from the newest of them: a changed file gets a new URL, so the
        # browser never pairs a new bundle with a cached old stylesheet.
        version = int(max(path.stat().st_mtime for path in [bundle, *(ROOT / 'app/static/css').rglob('*.css')]))
        from app.services.content.store_settings import seo_for_page
        return templates.TemplateResponse(request=request, name='react.html', context={'version': version, 'seo': seo_for_page()}, status_code=status_code)
    return templates.TemplateResponse(request=request, name='base.html', context={}, status_code=status_code)

async def lost_page(request: Request, exc: StarletteHTTPException):
    """A browser opening an address the shop does not have gets the shop and its own "lost" page (the React catch-all
    route), still with status 404. API calls, static files and clients that do not ask for HTML keep the JSON answer."""
    path = request.url.path
    if exc.status_code == 404 and request.method in ('GET', 'HEAD') and not path.startswith(('/api/', '/static/')) \
            and 'text/html' in request.headers.get('accept', ''):
        return page(request, status_code=404)
    return await http_exception_handler(request, exc)
