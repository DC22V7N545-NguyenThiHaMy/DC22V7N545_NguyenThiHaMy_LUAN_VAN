"""Helpers shared by several shop route modules."""
from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from app.models import Cart, CartItem, Product


def get_product(db, product_id):
    product = db.get(Product, product_id)
    if not product or not product.active:
        raise HTTPException(404, 'Không tìm thấy sản phẩm.')
    return product

def user_cart(db, user_id, *, lock=False, create=True):
    query = select(Cart).where(Cart.user_id == user_id)
    if lock:
        if db.get_bind().dialect.name == 'sqlite':
            db.execute(update(Cart).where(Cart.user_id == user_id).values(user_id=Cart.user_id)
                       .execution_options(synchronize_session=False))
        query = query.with_for_update()
    cart = db.scalar(query)
    if cart or not create:
        return cart
    try:
        with db.begin_nested():
            cart = Cart(user_id=user_id)
            db.add(cart)
            db.flush()
    except IntegrityError:
        cart = db.scalar(query)
        if cart is None:
            raise
    return cart

def cart_items(db, cart, variant_ids=None):
    requested = set(variant_ids) if variant_ids is not None else None
    items = []
    if cart:
        query = select(CartItem).where(CartItem.cart_id == cart.id).order_by(CartItem.product_variant_id)
        if requested is not None:
            query = query.where(CartItem.product_variant_id.in_(requested))
        items = db.scalars(query).all()
    if requested is not None and len(items) != len(requested):
        raise HTTPException(409, 'Sản phẩm đã chọn không còn trong giỏ. Vui lòng quay lại giỏ hàng để chọn lại.')
    return items
