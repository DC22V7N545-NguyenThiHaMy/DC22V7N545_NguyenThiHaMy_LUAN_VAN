"""payOS (Casso) payment links: open to individuals with a personal bank account. Off until the three PAYOS_* keys are set.

Create: POST /v2/payment-requests with x-client-id / x-api-key headers and an HMAC-SHA256 signature (checksum key) over
  amount, cancelUrl, description, orderCode, returnUrl  — "key=value" joined with '&', keys in alphabetical order.
  An optional expiredAt (Unix seconds) closes the link at the order's payment deadline; it is not signed.
Webhook: the JSON "data" object is signed the same way over all of its keys (sorted, null as empty). The browser return URL is
not signed, so a return is only trusted after the payment request is read back from the payOS API.
Keys: https://my.payos.vn (Kênh thanh toán).
"""
import hashlib
import hmac
import time
import httpx
from app.core.config import settings

API = 'https://api-merchant.payos.vn/v2/payment-requests'
# orderCode must be a unique integer per attempt: order id followed by five digits of the clock.
ATTEMPT = 100000

def configured():
    return bool(settings.payos_client_id and settings.payos_api_key and settings.payos_checksum_key)

def _value(value):
    return '' if value is None else str(value).lower() if isinstance(value, bool) else str(value)

def sign(data):
    raw = '&'.join(f'{key}={_value(data[key])}' for key in sorted(data))
    return hmac.new(settings.payos_checksum_key.encode(), raw.encode(), hashlib.sha256).hexdigest()

def order_code(order):
    return order.id * ATTEMPT + int(time.time()) % ATTEMPT

def order_id(code):
    try:
        return int(code) // ATTEMPT
    except (TypeError, ValueError):
        return None

def _headers():
    return {'x-client-id': settings.payos_client_id, 'x-api-key': settings.payos_api_key}

def create_link(order, expires_at=None, http=None, return_url=None, cancel_url=None):
    """Create a payment link; returns (checkoutUrl, orderCode). `expires_at` (Unix seconds, not part of the signature) makes
    payOS refuse payment after the order's own deadline. The return/cancel URLs default to the configured ones.
    `http` is injectable for tests."""
    fields = {'amount': order.total_amount, 'cancelUrl': cancel_url or settings.payos_cancel_url, 'description': f'HYMA{order.id:05d}',
              'orderCode': order_code(order), 'returnUrl': return_url or settings.payos_return_url}
    extra = {'expiredAt': int(expires_at)} if expires_at else {}
    response = (http or _post)(API, {**fields, **extra, 'signature': sign(fields)}, _headers())
    if response.get('code') != '00' or not (response.get('data') or {}).get('checkoutUrl'):
        raise RuntimeError(response.get('desc') or 'payOS từ chối tạo link thanh toán.')
    return response['data']['checkoutUrl'], fields['orderCode']

def cancel_link(code, reason, http=None):
    """Close a pending payment link so it can no longer be paid; payOS answers code '00' when it did."""
    response = (http or _post)(f'{API}/{int(code)}/cancel', {'cancellationReason': reason}, _headers())
    if response.get('code') != '00':
        raise RuntimeError(response.get('desc') or 'payOS không hủy được link thanh toán.')

def payment_status(code, http=None):
    """(status, amount) read back from payOS for an orderCode, e.g. ('PAID', 990000)."""
    response = (http or _get)(f'{API}/{int(code)}', _headers())
    data = response.get('data') or {}
    if response.get('code') != '00':
        raise RuntimeError(response.get('desc') or 'Không đọc được trạng thái payOS.')
    return data.get('status'), int(data.get('amount') or 0)

def verify_webhook(body):
    """(valid signature, paid, order id, amount, reference) for a webhook body."""
    data = body.get('data') or {}
    received = body.get('signature') or ''
    valid = bool(data) and bool(received) and hmac.compare_digest(sign(data), received)
    paid = valid and data.get('code') == '00' and body.get('success', True) is not False
    return valid, paid, order_id(data.get('orderCode')), int(data.get('amount') or 0), str(data.get('reference') or '')

def _post(url, payload, headers):
    with httpx.Client(timeout=20) as client:
        return client.post(url, json=payload, headers=headers).json()

def _get(url, headers):
    with httpx.Client(timeout=20) as client:
        return client.get(url, headers=headers).json()
