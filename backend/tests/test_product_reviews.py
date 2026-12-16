from sqlalchemy import delete, select

from app.core.database import SessionLocal
from app.models import Interaction, Order, OrderItem, Product, ProductVariant, Review, User


def test_review_totals_filters_and_verified_shopper(user, delivered_order):
    with SessionLocal() as db:
        source = db.get(Product, 1)
        product = Product(name='Thiết kế kiểm thử đánh giá', description=source.description, thumbnail=source.thumbnail,
                          category_id=source.category_id, brand_id=source.brand_id, price=source.price)
        variant = ProductVariant(size='M', color='Đen', stock=2)
        product.variants.append(variant)
        db.add(product)
        db.flush()
        product_id = product.id
        shopper = db.scalar(select(User).where(User.email == 'myy@hyma.vn'))
        sample = db.scalar(select(User).where(User.email == 'demo01@hyma.vn'))
        other = db.scalar(select(User).where(User.email == 'demo02@hyma.vn'))
        non_buyer = db.scalar(select(User).where(User.email == 'demo03@hyma.vn'))
        order = Order(user_id=shopper.id, full_name=shopper.full_name, phone='0900000000', address='Địa chỉ kiểm thử',
                      total_amount=product.price, status='Đang giao')
        order.items.append(OrderItem(product_variant_id=variant.id, quantity=1, unit_price=product.price))
        db.add_all([
            order,
            Review(user_id=shopper.id, product_id=product_id, rating=3, comment='Đang chờ duyệt.', status='pending'),
            Review(user_id=sample.id, product_id=product_id, rating=1, comment='Đánh giá mẫu.', simulated=True),
            Review(user_id=other.id, product_id=product_id, rating=4, comment='Có ảnh thực tế.', image_path=source.thumbnail),
            Review(user_id=non_buyer.id, product_id=product_id, rating=2, comment='Đánh giá cũ chưa có đơn.'),
        ])
        db.commit()
        order_id = order.id
    try:
        url = f'/api/products/{product_id}/reviews'
        detail_url = f'/api/products/{product_id}'
        payload = {'rating': 5, 'comment': 'Mình đã nhận hàng, vải rất đẹp.'}
        # A delivered purchase of a different design gives no permission for this one.
        delivered_order(1)
        assert user.post(url, json=payload).status_code == 403
        assert user.post(f'{url}/photo', files={'file': ('anh.png', b'', 'image/png')}).status_code == 403
        assert user.get(detail_url).json()['review_count'] == 0
        with SessionLocal.begin() as db:
            db.get(Order, order_id).status = 'Đã hủy'
        assert user.post(url, json=payload).status_code == 403
        assert user.get(detail_url).json()['sold'] == 0

        with SessionLocal.begin() as db:
            db.get(Order, order_id).status = 'Đã giao'
            for email in ('demo01@hyma.vn', 'demo02@hyma.vn'):
                buyer = db.scalar(select(User).where(User.email == email))
                purchase = Order(user_id=buyer.id, full_name=buyer.full_name, phone='0900000000', address='Địa chỉ kiểm thử',
                                 total_amount=product.price, status='Đã giao')
                purchase.items.append(OrderItem(product_variant_id=variant.id, quantity=1, unit_price=product.price))
                db.add(purchase)
        legacy = user.get(url).json()
        assert isinstance(legacy, list) and len(legacy) == 2
        assert all(row['verified_purchase'] != row['simulated'] for row in legacy)

        filtered = user.get(url, params={'summary': True, 'limit': 1, 'has_photo': True}).json()
        assert [row['rating'] for row in filtered['items']] == [4]
        assert filtered['summary'] == {'total': 2, 'average': 2.5, 'counts': [1, 0, 0, 1, 0], 'photos': 1, 'simulated': 1}
        assert filtered['own']['status'] == 'pending'

        saved = user.post(url, json=payload)
        assert saved.status_code == 200 and saved.json()['status'] == 'published'
        newest = user.get(url, params={'summary': True, 'rating': 5}).json()
        assert len(newest['items']) == 1 and newest['items'][0]['verified_purchase'] is True
        assert newest['items'][0]['mine'] is True and newest['items'][0]['simulated'] is False
        assert newest['summary']['counts'] == [1, 0, 0, 1, 1]
        assert newest['own']['rating'] == 5
        detail = user.get(detail_url).json()
        assert detail['sold'] == detail['simulated_sold'] == detail['review_count'] == 3

        second = user.get(url, params={'offset': 1, 'limit': 1}).json()
        assert len(second) == 1 and second[0]['id'] == legacy[1]['id']
        assert user.get(url, params={'rating': 6}).status_code == 422
        assert user.post('/api/auth/logout').status_code == 200
        public = user.get(url, params={'summary': True, 'rating': 5}).json()
        assert public['own'] is None and public['items'][0]['mine'] is False
    finally:
        with SessionLocal() as db:
            db.execute(delete(Review).where(Review.product_id == product_id))
            db.execute(delete(Interaction).where(Interaction.product_id == product_id))
            orders = select(Order).join(OrderItem, Order.id == OrderItem.order_id).where(OrderItem.product_variant_id == variant.id)
            for purchase in db.scalars(orders):
                db.delete(purchase)
            db.flush()
            db.delete(db.get(Product, product_id))
            db.commit()
