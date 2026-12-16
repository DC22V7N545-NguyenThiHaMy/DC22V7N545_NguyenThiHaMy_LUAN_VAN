"""Bind the browser OAuth callback to the WebView that started the request."""
from datetime import timedelta
from hashlib import sha256
import secrets
from urllib.parse import urlsplit

from sqlalchemy import delete, select, update

from app.core.config import settings
from app.models import MobileOAuth, now
from app.services.accounts import facebook_oauth, google_oauth

COOKIE = 'hyma_mobile_oauth'
PATH = '/api/auth/mobile'
TTL = 600

PROVIDERS = {'google': google_oauth, 'facebook': facebook_oauth}


def available(request, provider):
    callback = urlsplit(getattr(settings, f'{provider}_redirect_uri'))
    origin = callback._replace(path='', query='', fragment='').geturl()
    return (PROVIDERS[provider].configured() and settings.cookie_secure and callback.scheme == 'https'
            and callback.path == f'/api/auth/{provider}/callback' and not callback.query and not callback.fragment
            and origin == str(request.base_url).rstrip('/'))


def digest(value):
    return sha256(value.encode()).hexdigest()


def create(db, provider, target, previous):
    db.execute(delete(MobileOAuth).where(MobileOAuth.expires_at <= now()))
    if previous:
        db.execute(delete(MobileOAuth).where(MobileOAuth.device_hash == digest(previous)))
    launch, device = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    db.add(MobileOAuth(launch_hash=digest(launch), device_hash=digest(device), provider=provider, return_to=target,
                       expires_at=now() + timedelta(seconds=TTL)))
    db.commit()
    return launch, device


def begin_browser(db, provider, launch, state):
    changed = db.execute(update(MobileOAuth).where(
        MobileOAuth.launch_hash == digest(launch), MobileOAuth.provider == provider,
        MobileOAuth.expires_at > now(), MobileOAuth.started.is_(False),
    ).values(started=True, state_hash=digest(state)))
    db.commit()
    return changed.rowcount == 1


def claim_callback(db, provider, state):
    launch = db.scalar(update(MobileOAuth).where(
        MobileOAuth.state_hash == digest(state), MobileOAuth.provider == provider, MobileOAuth.expires_at > now(),
    ).values(state_hash=None).returning(MobileOAuth.launch_hash))
    db.commit()
    return launch


def finish(db, launch, result, user_id=None):
    db.execute(update(MobileOAuth).where(MobileOAuth.launch_hash == launch, MobileOAuth.expires_at > now())
               .values(result=result, user_id=user_id))
    db.commit()


def lookup(db, device):
    return db.scalar(select(MobileOAuth).where(MobileOAuth.device_hash == digest(device), MobileOAuth.expires_at > now()))


def consume(db, attempt):
    return db.execute(delete(MobileOAuth).where(MobileOAuth.launch_hash == attempt.launch_hash,
                                              MobileOAuth.expires_at > now())).rowcount == 1
