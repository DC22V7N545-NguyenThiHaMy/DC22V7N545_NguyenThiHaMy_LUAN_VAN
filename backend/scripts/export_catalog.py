import csv
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from app.core.database import SessionLocal
from app.repositories.catalog import active_products
from app.core.config import ROOT

if __name__=='__main__':
    target=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'data/raw/products.csv'
    # original_price, sizes and stock (owner, 01/12/2026) use the import format of app/services/catalog/importer.py: sizes
    # joined by '|', stock as one number per size. The import gives every size the same stock, so a product whose sizes
    # differ is written with its average per size (rounded), which keeps its total stock about the same on re-import.
    # stock_by_size keeps the exact stock of each size ('S:15|M:25'); sizes_out lists the sold-out sizes of a design still
    # in stock ('M|L'), the admin's "Có size hết hàng" warning. The import reads neither.
    columns=['name','description','price','original_price','gender','color','material','style','season','thumbnail','category','brand','clip_text','sizes','stock','stock_by_size','sizes_out']
    with SessionLocal() as db, target.open('w',encoding='utf-8-sig',newline='') as output:
        writer=csv.DictWriter(output,fieldnames=columns)
        writer.writeheader()
        for p in active_products(db):
            values={key:getattr(p,key) for key in columns if key not in ['category','brand','sizes','stock','stock_by_size','sizes_out']}
            shown=[v for v in sorted(p.variants,key=lambda v:v.id) if not v.hidden]
            values.update(category=p.category.name,brand=p.brand.name,original_price=p.original_price or '',
                          sizes='|'.join(v.size for v in shown),stock=round(sum(v.stock for v in shown)/len(shown)) if shown else 0,
                          stock_by_size='|'.join(f'{v.size}:{v.stock}' for v in shown),
                          sizes_out='|'.join(v.size for v in shown if not v.stock) if any(v.stock for v in shown) else '')
            writer.writerow(values)
    print('Exported catalog CSV.')
