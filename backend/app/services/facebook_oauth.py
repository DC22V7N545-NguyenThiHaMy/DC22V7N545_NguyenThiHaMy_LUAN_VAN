"""Facebook Login, OAuth 2.0 authorization-code flow, using httpx (no extra dependency)."""
from urllib.parse import urlencode
import httpx
from app.core.config import settings

AUTH_URL = 'https://www.facebook.com/v21.0/dialog/oauth'
TOKEN_URL = 'https://graph.facebook.com/v21.0/oauth/access_token'
USERINFO_URL = 'https://graph.facebook.com/me'

def configured():
    return bool(settings.facebook_app_id and settings.facebook_app_secret)

def authorization_url(state):
    return AUTH_URL + '?' + urlencode({'client_id': settings.facebook_app_id, 'redirect_uri': settings.facebook_redirect_uri,
                                       'state': state, 'response_type': 'code', 'scope': 'email,public_profile'})

def fetch_userinfo(code):
    """Exchange the code server-side and return Facebook's profile (id, name, email when the person shared it)."""
    with httpx.Client(timeout=15) as client:
        token = client.get(TOKEN_URL, params={'client_id': settings.facebook_app_id, 'client_secret': settings.facebook_app_secret,
                                              'redirect_uri': settings.facebook_redirect_uri, 'code': code})
        token.raise_for_status()
        info = client.get(USERINFO_URL, params={'fields': 'id,name,email', 'access_token': token.json()['access_token']})
        info.raise_for_status()
        return info.json()
