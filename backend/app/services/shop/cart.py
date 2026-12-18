"""What the shop routes in app/routes/shop/cart.py do: reads, writes and checks behind each endpoint."""
from fastapi import HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from app.models import CartItem, Favorite, Product, ProductVariant
from app.repositories.catalog import serialize_product
from app.schemas import CartAdd, CartRemoveSelected, Quantity
from app.services.commerce.orders import shipping_fee
from app.services.commerce.pricing import effective_prices
from app.services.recommendation.interactions import record
from app.services.shop.common import cart_items, get_product, user_cart


def favorites(user, db: Session):
    return [serialize_product(p) for p in db.scalars(select(Product).join(Favorite, Favorite.product_id == Product.id).where(Favorite.user_id == user.id, Product.active.is_(True)).order_by(Favorite.created_at.desc()))]

def favorite(product_id: int, user, db: Session):
    get_product(db, product_id)
    found = db.scalar(select(Favorite).where(Favorite.user_id == user.id, Favorite.product_id == product_id))
    if found:
        db.delete(found)
    else:
        db.add(Favorite(user_id=user.id, product_id=product_id))
        record(db, user, product_id, 'favorite', source='favorite')
    db.commit()
    return {'favorite': not bool(found)}

def cart_payload(db, user_id, variant_ids=None):
    items = sorted(cart_items(db, user_cart(db, user_id), variant_ids), key=lambda item: item.id)
    result = [{'id': i.id, 'quantity': i.quantity, 'size': i.variant.size, 'stock': i.variant.stock, 'variant_id': i.product_variant_id, 'product': serialize_product(i.variant.product)} for i in items]
    # The price after a running sale program (services/commerce/pricing.py); vouchers and free shipping count from this subtotal.
    prices = effective_prices(db, [i.variant.product for i in items])
    total = sum(i.quantity * prices[i.variant.product_id] for i in items)
    return {'items': result, 'total': total, 'shipping': shipping_fee(total), 'count': sum(i.quantity for i in items)}

def cart(user, db: Session):
    result = cart_payload(db, user.id)
    db.commit()
    return result

def stock_message(variant, in_cart=0):
    """Why a quantity was refused: how many the size has left and, when adding, how many the bag already holds."""
    left = f'Size {variant.size} chỉ còn {variant.stock} sản phẩm'
    return f'{left}, giỏ hàng của bạn đã có {in_cart}.' if in_cart else f'{left}.'

def add_cart(payload: CartAdd, user, db: Session):
    cart = user_cart(db, user.id, lock=True)
    variant = db.get(ProductVariant, payload.variant_id)
    if not variant or variant.hidden or not variant.product.active:
        raise HTTPException(404, 'Không tìm thấy phân loại sản phẩm.')
    item = db.scalar(select(CartItem).where(CartItem.cart_id == cart.id, CartItem.product_variant_id == variant.id))
    in_cart = item.quantity if item else 0
    quantity = payload.quantity + in_cart
    if quantity > variant.stock:
        raise HTTPException(409, stock_message(variant, in_cart))
    if item: item.quantity = quantity
    else: db.add(CartItem(cart_id=cart.id, product_variant_id=variant.id, quantity=quantity))
    record(db, user, variant.product_id, 'cart', source='cart')
    db.commit()
    return cart_payload(db, user.id)

def owned_cart_item(db, user, item_id):
    cart = user_cart(db, user.id, lock=True, create=False)
    if not cart: raise HTTPException(404, 'Không tìm thấy sản phẩm trong giỏ hàng.')
    item = db.scalar(select(CartItem).where(CartItem.id == item_id, CartItem.cart_id == cart.id))
    if not item: raise HTTPException(404, 'Không tìm thấy sản phẩm trong giỏ hàng.')
    return item

def change_quantity(item_id: int, payload: Quantity, user, db: Session):
    item = owned_cart_item(db, user, item_id)
    if payload.quantity > item.variant.stock: raise HTTPException(409, stock_message(item.variant))
    item.quantity = payload.quantity
    db.commit()
    return cart_payload(db, user.id)

def remove_cart(item_id: int, user, db: Session):
    db.delete(owned_cart_item(db, user, item_id))
    db.commit()
    return cart_payload(db, user.id)

def remove_cart_selection(payload: CartRemoveSelected, user, db: Session):
    cart = user_cart(db, user.id, lock=True)
    db.execute(delete(CartItem).where(CartItem.cart_id == cart.id, CartItem.product_variant_id.in_(set(payload.variant_ids))))
    db.commit()
    return cart_payload(db, user.id)
