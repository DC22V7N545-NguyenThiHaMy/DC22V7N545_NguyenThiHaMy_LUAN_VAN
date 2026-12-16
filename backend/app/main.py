import logging
import mimetypes
import threading
from contextlib import asynccontextmanager
from urllib.parse import urlparse
from fastapi import FastAPI, Request
from fastapi.exception_handlers import http_exception_handler
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from sqlalchemy import update
from starlette.exceptions import HTTPException as StarletteHTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.gzip import GZipMiddleware
from app.core.config import ROOT, settings
from app.core.database import engine, SessionLocal
from app.models import ModelRun, now
from app.routes import api, admin, auth, storefront
from app.core.migrations import upgrade_database

logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(name)s %(message)s')

@asynccontextmanager
async def lifespan(app):
    upgrade_database(engine)
    with SessionLocal() as db:
        db.execute(update(ModelRun).where(ModelRun.status == 'running').values(status='failed', message='Tác vụ bị gián đoạn khi máy chủ khởi động lại.', finished_at=now()))
        db.commit()
        # The first three Cảm hứng articles, once, when the table is empty (plan 2026-12-05-admin-l4-site-content).
        from app.services.content.articles import ensure_articles
        ensure_articles(db)
        # Points for the orders delivered before reward points existed, once (plan 2026-12-03-account-addresses-returns-points).
        from app.services.commerce.points import ensure_backfill
        ensure_backfill(db)
    if settings.clip_warmup:
        threading.Thread(target=warm_up_recommenders, daemon=True).start()
        threading.Thread(target=warm_up_clip, daemon=True).start()
    stop = threading.Event()
    if settings.payment_timeout_minutes > 0:
        threading.Thread(target=sweep_unpaid_orders, args=(stop,), daemon=True).start()
    yield
    stop.set()

def sweep_unpaid_orders(stop, every=60):
    """Once a minute: cancel online orders whose payment window closed, so their stock goes back on sale."""
    from app.services.commerce.orders import expire_unpaid_orders
    while not stop.wait(every):
        try:
            with SessionLocal() as db:
                if cancelled := expire_unpaid_orders(db):
                    logging.getLogger(__name__).info('Cancelled %s unpaid order(s) past the payment deadline', cancelled)
        except Exception:
            logging.getLogger(__name__).exception('Unpaid-order sweep failed')

def warm_up_recommenders():
    # The first page after a restart used to wait about 6 s while the behaviour models were fitted (and sklearn, which the
    # recommenders now import only when they need it, was loaded): fit them here, behind the open port, for a guest's home
    # page and a viewing session. Nothing is written (log=False); a failure only means the first request fits them itself.
    from app.ai.hybrid_recommender import recommend, session_recommend
    from app.repositories.catalog import active_products
    try:
        with SessionLocal() as db:
            products = active_products(db)
            if products:
                recommend(db, None, 'hybrid', k=8, log=False)
                session_recommend(db, [products[0].id], k=8)
                logging.getLogger(__name__).info('Recommender warm-up finished')
    except Exception:
        logging.getLogger(__name__).exception('Recommender warm-up failed')

def warm_up_clip():
    # Only worth it when embeddings exist; failures are logged and the first request simply loads the model itself.
    from app.ai.content_recommender import load_embeddings
    from app.repositories.catalog import active_products
    try:
        with SessionLocal() as db:
            if load_embeddings(db, active_products(db), kind='image'):
                from app.ai.clip_encoder import get_encoder
                get_encoder()
                logging.getLogger(__name__).info('CLIP warm-up finished')
    except Exception:
        logging.getLogger(__name__).exception('CLIP warm-up failed')

app = FastAPI(title='HỲ.MA • API thời trang & gợi ý', version='1.0.0', lifespan=lifespan)

# The Windows registry often lacks these (webp can even come back empty): static files would go out as octet-stream.
for kind, ext in [('font/woff2', '.woff2'), ('font/woff', '.woff'), ('image/webp', '.webp'), ('image/avif', '.avif')]:
    mimetypes.add_type(kind, ext)

class StaticGZip:
    """Gzip for the files under /static (scripts, styles, SVG, JSON): about 1 MB less on a first visit, since uvicorn
    serves them as they are and no proxy sits in front. Images, fonts and video are already compressed and are skipped.
    API answers and pages are left alone: they can hold account data next to text a visitor typed (BREACH)."""
    def __init__(self, app):
        self.app = app
        self.gzip = GZipMiddleware(app, minimum_size=1024, compresslevel=6)

    async def __call__(self, scope, receive, send):
        if scope['type'] == 'http' and scope['path'].startswith('/static/'):
            return await self.gzip(scope, receive, send)
        return await self.app(scope, receive, send)

app.add_middleware(StaticGZip)

@app.middleware('http')
async def security_headers(request: Request, call_next):
    if request.method not in ['GET', 'HEAD', 'OPTIONS']:
        origin = request.headers.get('origin')
        fetch_site = request.headers.get('sec-fetch-site')
        trusted = origin and origin.rstrip('/') in settings.cors_origin_list
        if not trusted and ((origin and urlparse(origin).netloc != request.headers.get('host')) or fetch_site == 'cross-site'):
            return JSONResponse({'detail': 'Yêu cầu phải đến từ chính website.'}, status_code=403)
    response = await call_next(request)
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-Frame-Options'] = 'SAMEORIGIN'
    response.headers.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')
    if request.url.path.startswith('/api/'):
        response.headers['Cache-Control'] = 'no-store'
    elif request.url.path.startswith('/static/uploads/'):
        # Product photos can be replaced in place (same file name). Without a header the browser caches them
        # heuristically for hours; no-cache makes it revalidate by ETag (a cheap 304 when unchanged).
        response.headers['Cache-Control'] = 'no-cache'
    return response

# Registered after security_headers so it is outermost and answers preflights first. Off unless CORS_ORIGINS is set.
if settings.cors_origin_list:
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_credentials=True,
                       allow_methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], allow_headers=['Content-Type'])

app.include_router(auth.router)
app.include_router(api.router)
app.include_router(admin.router)
app.include_router(storefront.router)
@app.get('/thumb/{width}/{folder}/{name}', include_in_schema=False)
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

app.mount('/static', StaticFiles(directory=ROOT / 'app/static'), name='static')
templates = Jinja2Templates(directory=ROOT / 'app/templates')

@app.get('/')
@app.get('/san-pham')
@app.get('/san-pham/{product_id}')
@app.get('/danh-rieng-cho-ban')
@app.get('/yeu-thich')
@app.get('/gio-hang')
@app.get('/thanh-toan')
@app.get('/tai-khoan')
@app.get('/don-hang')
@app.get('/doi-tra')
@app.get('/diem-thuong')
@app.get('/thong-bao')
@app.get('/so-sanh')
@app.get('/phoi-do')
@app.get('/tim-bang-anh')
@app.get('/quan-tri')
@app.get('/quan-tri/{section}')
@app.get('/quan-tri/san-pham/moi')            # the add-a-design page (02/12/2026)
@app.get('/quan-tri/san-pham/{product_id}/sua')  # the edit-a-design page
@app.get('/thong-tin/{slug}')
@app.get('/gioi-thieu')
@app.get('/lien-he')
@app.get('/cam-hung')
@app.get('/cam-hung/{slug}')
@app.get('/bo-suu-tap')
@app.get('/bo-suu-tap/{slug}')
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

@app.exception_handler(StarletteHTTPException)
async def lost_page(request: Request, exc: StarletteHTTPException):
    """A browser opening an address the shop does not have gets the shop and its own "lost" page (the React catch-all
    route), still with status 404. API calls, static files and clients that do not ask for HTML keep the JSON answer."""
    path = request.url.path
    if exc.status_code == 404 and request.method in ('GET', 'HEAD') and not path.startswith(('/api/', '/static/')) \
            and 'text/html' in request.headers.get('accept', ''):
        return page(request, status_code=404)
    return await http_exception_handler(request, exc)
