"""Favourites, the cart and vouchers under /api."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas import CartAdd, CartRemoveSelected, CartVariantId, Quantity
from app.services.accounts.auth import current_user
from app.services.shop import cart as cart_service
from app.services.shop.cart import cart_payload

router = APIRouter(prefix='/api')

@router.get('/favorites')
def favorites(user=Depends(current_user), db: Session = Depends(get_db)):
    return cart_service.favorites(user=user, db=db)

@router.post('/favorites/{product_id}')
def favorite(product_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    return cart_service.favorite(product_id=product_id, user=user, db=db)

@router.get('/cart')
def cart(user=Depends(current_user), db: Session = Depends(get_db)):
    return cart_service.cart(user=user, db=db)

@router.post('/cart', status_code=201)
def add_cart(payload: CartAdd, user=Depends(current_user), db: Session = Depends(get_db)):
    return cart_service.add_cart(payload=payload, user=user, db=db)

@router.patch('/cart/{item_id}')
def change_quantity(item_id: int, payload: Quantity, user=Depends(current_user), db: Session = Depends(get_db)):
    return cart_service.change_quantity(item_id=item_id, payload=payload, user=user, db=db)

@router.delete('/cart/{item_id}')
def remove_cart(item_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    return cart_service.remove_cart(item_id=item_id, user=user, db=db)

@router.post('/cart/remove-selected')
def remove_cart_selection(payload: CartRemoveSelected, user=Depends(current_user), db: Session = Depends(get_db)):
    return cart_service.remove_cart_selection(payload=payload, user=user, db=db)

@router.get('/cart/voucher')
def voucher_preview(code: str = Query(min_length=1, max_length=30), province: str = Query('', max_length=40),
                    variant_ids: list[CartVariantId] | None = Query(None, min_length=1),
                    user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce.orders import VoucherError, price_with_voucher, shipping_fee
    subtotal = cart_payload(db, user.id, variant_ids)['total']
    try:
        voucher, discount, shipping_discount = price_with_voucher(db, code, subtotal, province or None)
    except VoucherError as error:
        raise HTTPException(422, str(error))
    shipping = shipping_fee(subtotal, province or None)
    return {'code': voucher.code, 'description': voucher.description, 'discount': discount, 'shipping_discount': shipping_discount,
            'subtotal': subtotal, 'shipping': shipping, 'total': subtotal - discount + shipping - shipping_discount}

@router.get('/vouchers')
def my_vouchers(user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce.orders import vouchers_for
    return vouchers_for(db, user)
