from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.ai.outfit import shop_the_look
from app.database import Base
from app.models import Product
from app.services.render_looks import seed_render_looks
from app.services.seed import seed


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
