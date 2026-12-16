from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/: data/, artifacts/ and app/static live under it; .env stays one level up, at the repository root.
ROOT = Path(__file__).resolve().parent.parent

class Settings(BaseSettings):
    database_url: str = f"sqlite:///{(ROOT / 'data/hyma.db').as_posix()}"
    cookie_secure: bool = False
    clip_model: str = 'openai/clip-vit-base-patch32'
    clip_device: str = 'cpu'
    # Load CLIP and fingerprint the catalog in a background thread at startup, so the first text/image search is fast.
    clip_warmup: bool = True
    hybrid_alpha: float = 0.5
    cors_origins: str = ''
    cookie_samesite: str = 'lax'
    session_days: int = 7
    rate_limit_per_minute: int = 20
    max_upload_mb: int = 5
    smtp_host: str = ''
    smtp_port: int = 587
    smtp_user: str = ''
    smtp_password: str = ''
    smtp_from: str = ''
    smtp_security: str = 'starttls'
    email_code_minutes: int = 10
    email_resend_seconds: int = 120
    google_client_id: str = ''
    google_client_secret: str = ''
    google_redirect_uri: str = 'http://127.0.0.1:8010/api/auth/google/callback'
    # Facebook Login (optional). The redirect URI must match the Facebook app exactly. Empty id/secret hides a working
    # login and the button explains that it is not configured yet.
    facebook_app_id: str = ''
    facebook_app_secret: str = ''
    facebook_redirect_uri: str = 'http://127.0.0.1:8010/api/auth/facebook/callback'
    frontend: str = 'react'
    # VietQR bank transfer to a personal account (optional): bank code or BIN (e.g. MB, VCB, 970422), account number, holder name.
    vietqr_bank: str = ''
    vietqr_account_no: str = ''
    vietqr_account_name: str = ''
    # payOS payment links (optional, individuals can register at my.payos.vn). The webhook needs a public URL;
    # on a local machine the return page reads the status back from payOS instead.
    payos_client_id: str = ''
    payos_api_key: str = ''
    payos_checksum_key: str = ''
    payos_return_url: str = 'http://127.0.0.1:8010/api/payments/payos/return'
    payos_cancel_url: str = 'http://127.0.0.1:8010/api/payments/payos/return?cancel=true'
    # VietQR / payOS orders hold their stock for this long; still unpaid afterwards they are cancelled. 0 turns expiry off.
    payment_timeout_minutes: int = 30
    # AI endpoints that run CLIP on the CPU (image and text search): requests per minute per client address.
    ai_rate_limit_per_minute: int = 30
    # NVIDIA takes precedence when a key is set; Gemini is optional when NVIDIA is unconfigured.
    nvidia_api_key: str = ''
    nvidia_model: str = 'nvidia/ising-calibration-1.5-31b'
    gemini_api_key: str = ''
    gemini_model: str = 'gemini-3.5-flash-lite'

    @property
    def cors_origin_list(self):
        return [o.strip().rstrip('/') for o in self.cors_origins.split(',') if o.strip()]

    model_config = SettingsConfigDict(env_file=str(ROOT.parent / '.env'), extra='ignore')

settings = Settings()
for directory in ['data', 'data/embeddings', 'app/static/uploads']:
    (ROOT / directory).mkdir(parents=True, exist_ok=True)
