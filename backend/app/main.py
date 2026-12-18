import logging
import mimetypes
import threading
from contextlib import asynccontextmanager
from urllib.parse import urlparse
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import update
from starlette.exceptions import HTTPException as StarletteHTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.gzip import GZipMiddleware
from app.ai import clip_encoder, content_recommender
from app.ai.hybrid_recommender import recommend, session_recommend
from app.core.config import ROOT, settings
from app.core.database import engine, SessionLocal
from app.models import ModelRun, now
from app.repositories.catalog import active_products
from app.routes import admin, auth, pages, shop
from app.core.migrations import upgrade_database
from app.services.commerce.orders import complete_unconfirmed_deliveries, expire_unpaid_orders
from app.services.commerce.points import ensure_backfill
from app.services.content.articles import ensure_articles

logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(name)s %(message)s')

@asynccontextmanager
async def lifespan(app):
    upgrade_database(engine)
    with SessionLocal() as db:
        db.execute(update(ModelRun).where(ModelRun.status == 'running').values(status='failed', message='Tác vụ bị gián đoạn khi máy chủ khởi động lại.', finished_at=now()))
        db.commit()
        # The first three Cảm hứng articles, once, when the table is empty (plan 2026-12-05-admin-l4-site-content).
        ensure_articles(db)
        # Points for the orders delivered before reward points existed, once (plan 2026-12-03-account-addresses-returns-points).
        ensure_backfill(db)
    if settings.clip_warmup:
        threading.Thread(target=warm_up_recommenders, daemon=True).start()
        threading.Thread(target=warm_up_clip, daemon=True).start()
    stop = threading.Event()
    # Always on: besides unpaid orders (only when a payment window is set), it completes orders the customer did not confirm.
    threading.Thread(target=sweep_orders, args=(stop,), daemon=True).start()
    yield
    stop.set()

def sweep_orders(stop, every=60):
    """Once a minute: cancel online orders whose payment window closed, so their stock goes back on sale, and complete the
    orders delivered AUTO_COMPLETE_DAYS ago that the customer did not confirm (owner, 18/12/2026)."""
    log = logging.getLogger(__name__)
    while not stop.wait(every):
        try:
            with SessionLocal() as db:
                if cancelled := expire_unpaid_orders(db):
                    log.info('Cancelled %s unpaid order(s) past the payment deadline', cancelled)
                if completed := complete_unconfirmed_deliveries(db):
                    log.info('Completed %s delivered order(s) the customer did not confirm', completed)
        except Exception:
            log.exception('Order sweep failed')

def warm_up_recommenders():
    # The first page after a restart used to wait about 6 s while the behaviour models were fitted (and sklearn, which the
    # recommenders now import only when they need it, was loaded): fit them here, behind the open port, for a guest's home
    # page and a viewing session. Nothing is written (log=False); a failure only means the first request fits them itself.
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
    try:
        with SessionLocal() as db:
            if content_recommender.load_embeddings(db, active_products(db), kind='image'):
                clip_encoder.get_encoder()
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
for router in shop.ROUTERS + admin.ROUTERS:
    app.include_router(router)
app.mount('/static', StaticFiles(directory=ROOT / 'app/static'), name='static')
# Page addresses come after the API and /static; lost_page answers a browser's unknown address with the shop's 404 page.
app.include_router(pages.router)
app.add_exception_handler(StarletteHTTPException, pages.lost_page)
