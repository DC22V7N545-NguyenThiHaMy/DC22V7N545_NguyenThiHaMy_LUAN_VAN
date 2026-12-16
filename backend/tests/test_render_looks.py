from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.ai.outfit import shop_the_look
from app.core.database import Base
from app.models import Product
from app.services.demo.render_looks import seed_render_looks
from app.services.demo.seed import seed


def test_render_home_looks_match_storefront(client):
    engine = create_engine('sqlite://')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        seed(db, demo_login=False)
        assert seed_render_looks(db) == 9
        assert seed_render_looks(db) == 0

        looks = shop_the_look(db, stage=True)['looks']
        expected = ['sp566-1', 'sp697-1', 'sp569-1', 'sp538-1', 'sp354-1', 'sp561-1', 'sp166-1', 'sp559-1']
        assert [Path(look['cutout']).stem for look in looks] == expected
        assert looks[3]['items'][0]['name'] == 'Đầm maxi organza thêu hoa lan'
        assert [item['name'] for item in looks[4]['items']] == [
            'Áo sơ mi tay ngắn tím lavender thêu họa tiết', 'Quần ống suông kem',
        ]
        for look in looks:
            assert client.get(look['cutout']).status_code == 200
            for item in look['items']:
                assert item['stock'] > 0
                assert all(client.get(path).status_code == 200 for path in item['images'])

        sold_out = db.get(Product, looks[3]['id'])
        for variant in sold_out.variants:
            variant.stock = 0
        db.flush()
        remaining = shop_the_look(db, stage=True)['looks']
        assert [Path(look['cutout']).stem for look in remaining] == expected[:3] + expected[4:]
    engine.dispose()


def test_stage_piece_survives_a_new_main_photo(monkeypatch):
    # The owner replaced the beanie's main photo in the admin (10/12/2026) and it fell out of its look: a piece is found
    # by its product id while its other photos still carry the shop's sp<id>- name, and not when none do.
    from app.ai import outfit
    from app.models import ProductImage
    engine = create_engine('sqlite://')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        seed(db, demo_login=False)
        seed_render_looks(db)
        trousers = next(item for look in shop_the_look(db, stage=True)['looks'] for item in look['items']
                        if item['name'] == 'Quần ống suông kem')
        piece = db.get(Product, trousers['id'])
        monkeypatch.setitem(outfit.STAGE_PIECES, 'sp354-1', (f'sp{piece.id}-1',))
        piece.thumbnail = '/static/uploads/new-main-photo.jpg'
        for image in list(piece.images):
            db.delete(image)
        db.add(ProductImage(product_id=piece.id, image_path='/static/uploads/new-main-photo.jpg', is_primary=True))
        named = ProductImage(product_id=piece.id, image_path=f'/static/uploads/sp{piece.id}-2.jpg', is_primary=False)
        db.add(named)
        db.flush()
        db.expire(piece)

        def ids():
            look = next(look for look in shop_the_look(db, stage=True)['looks'] if Path(look['cutout']).stem == 'sp354-1')
            return [item['id'] for item in look['items']]
        assert ids()[1:] == [piece.id]
        db.delete(named)
        db.flush()
        db.expire(piece)
        assert ids()[1:] == []
    engine.dispose()
