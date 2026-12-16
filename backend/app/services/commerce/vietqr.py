"""VietQR bank transfer to a personal account: no merchant registration, no gateway.

The QR image comes from the free VietQR quick-link service (img.vietqr.io) with the amount and the order code filled in, so any
Vietnamese banking app can scan and pay. A bank account sends no callback, so the payment is confirmed by hand: the shopper
reports the transfer and an admin who sees the money arrive marks the order as paid.
"""
from urllib.parse import quote
from app.core.config import settings

def configured():
    return bool(settings.vietqr_bank and settings.vietqr_account_no)

def transfer_content(order):
    # Short, accent-free and unique: banks strip diacritics and limit the description length.
    return f'HYMA{order.id:05d}'

def payment_info(order):
    content = transfer_content(order)
    image = (f'https://img.vietqr.io/image/{quote(settings.vietqr_bank)}-{quote(settings.vietqr_account_no)}-compact2.png'
             f'?amount={order.total_amount}&addInfo={quote(content)}&accountName={quote(settings.vietqr_account_name)}')
    return {'image_url': image, 'bank': settings.vietqr_bank, 'account_no': settings.vietqr_account_no, 'account_name': settings.vietqr_account_name,
            'amount': order.total_amount, 'content': content}
