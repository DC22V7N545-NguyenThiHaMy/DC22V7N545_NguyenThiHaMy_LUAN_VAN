"""Checkout, orders, payments (PayOS return and webhook, bank transfer), shipping zones, returns and warranty under /api."""
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas import Checkout, ReturnIn, SelectedCheckout, WarrantyIn
from app.services.accounts.auth import current_user
from app.services.commerce import payos
from app.services.commerce.orders import GATEWAYS, settle_payment
from app.services.shop import orders as orders_service
from app.services.shop.orders import online_payment, owned_order, place_order

router = APIRouter(prefix='/api')

@router.get('/shipping/zones')
def shipping_zones(db: Session = Depends(get_db)):
    return orders_service.shipping_zones(db=db)

@router.post('/orders', status_code=201)
def checkout(payload: Checkout, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    return place_order(db, user, payload, request)

@router.post('/orders/selected', status_code=201)
def checkout_selected(payload: SelectedCheckout, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    return place_order(db, user, payload, request, payload.variant_ids)

@router.get('/orders')
def orders(user=Depends(current_user), db: Session = Depends(get_db)):
    return orders_service.orders(user=user, db=db)

@router.post('/orders/{order_id}/items/{item_id}/warranty', status_code=201)
def request_warranty(order_id: int, item_id: int, payload: WarrantyIn, user=Depends(current_user), db: Session = Depends(get_db)):
    return orders_service.request_warranty(order_id=order_id, item_id=item_id, payload=payload, user=user, db=db)

@router.post('/orders/{order_id}/pay')
def pay_again(order_id: int, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    order = owned_order(db, user, order_id)
    if order.payment_method not in GATEWAYS or order.payment_status == 'Đã thanh toán' or order.status == 'Đã hủy':
        raise HTTPException(409, 'Đơn hàng này không cần thanh toán trực tuyến.')
    return online_payment(db, order, request)

@router.post('/orders/{order_id}/transferred')
def report_transfer(order_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    """VietQR has no callback: the shopper reports the transfer, the shop confirms when the money shows up in the account."""
    return orders_service.report_transfer(order_id=order_id, user=user, db=db)

@router.post('/orders/{order_id}/received')
def confirm_received(order_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    """The customer confirms the parcel reached them; only they complete an order ("Đã giao"), or it completes by itself
    7 days after it shipped."""
    return orders_service.confirm_received(order_id=order_id, user=user, db=db)

@router.post('/orders/{order_id}/cancel')
def cancel_own_order(order_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    return orders_service.cancel_own_order(order_id=order_id, user=user, db=db)

@router.get('/returns')
def my_returns(user=Depends(current_user), db: Session = Depends(get_db)):
    return orders_service.my_returns(user=user, db=db)

@router.post('/orders/{order_id}/returns', status_code=201)
def request_return(order_id: int, payload: ReturnIn, user=Depends(current_user), db: Session = Depends(get_db)):
    return orders_service.request_return(order_id=order_id, payload=payload, user=user, db=db)

@router.post('/returns/{request_id}/photo')
async def return_photo(request_id: int, file: UploadFile = File(...), user=Depends(current_user), db: Session = Depends(get_db)):
    """One photo of the pieces, while the shop has not answered yet. Re-encoded like review photos."""
    return await orders_service.return_photo(request_id=request_id, file=file, user=user, db=db)

@router.post('/returns/{request_id}/cancel')
def withdraw_return(request_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    return orders_service.withdraw_return(request_id=request_id, user=user, db=db)

@router.get('/payments/payos/return')
def payos_return(orderCode: str = '', cancel: str = '', db: Session = Depends(get_db)):
    # The browser return is not signed, so the status is read back from payOS before anything changes.
    order_id = payos.order_id(orderCode)
    outcome = 'invalid'
    if payos.configured() and order_id:
        try:
            status, amount = payos.payment_status(orderCode)
            order, paid = settle_payment(db, 'payos', order_id, status == 'PAID', amount, f'{status} · {orderCode}')
            outcome = 'success' if paid else 'invalid' if not order else 'cancelled' if cancel == 'true' else 'failed'
        except Exception:
            outcome = 'failed' if cancel == 'true' else 'invalid'
    # Paid (as payOS itself says): the order confirmation. Anything else: the orders page, where payment can be retried.
    if outcome == 'success':
        return RedirectResponse(f'/thanh-toan?don={order_id}', 302)
    return RedirectResponse(f'/don-hang?payment={outcome}', 302)

@router.post('/payments/payos/webhook')
async def payos_webhook(request: Request, db: Session = Depends(get_db)):
    try:
        body = await request.json()
    except ValueError:
        raise HTTPException(400, 'Invalid body')
    valid, paid, order_id, amount, reference = payos.verify_webhook(body if isinstance(body, dict) else {})
    if not payos.configured() or not valid:
        raise HTTPException(400, 'Invalid signature')
    # payOS checks the webhook URL with a test call for an unknown order; acknowledge it without changing anything.
    settle_payment(db, 'payos', order_id, paid, amount, reference)
    return {'success': True}
