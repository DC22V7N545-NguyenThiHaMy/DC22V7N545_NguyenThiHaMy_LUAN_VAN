from .clip_encoder import get_encoder
from .content_recommender import load_embeddings
from app.repositories.catalog import active_products, serialize_product

def image_search(db, image, k=12):
    """Content-based retrieval only (CLIP image encoder → cosine with each product's image embedding); no CF, so never "Hybrid".
    Out-of-stock designs are left out as on every other list; equal scores fall back to the lower product id."""
    products = [p for p in active_products(db) if sum(v.stock for v in p.variants)]
    vectors = load_embeddings(db, products, kind='image')
    if not vectors:
        return None
    query = get_encoder().image(image)
    ranked = sorted(((p, float(query @ vectors[p.id])) for p in products if p.id in vectors), key=lambda pair: (-pair[1], pair[0].id))[:k]
    return [{'score': round(score, 5), **serialize_product(p), 'reason_code': 'similar_style'} for p, score in ranked]
