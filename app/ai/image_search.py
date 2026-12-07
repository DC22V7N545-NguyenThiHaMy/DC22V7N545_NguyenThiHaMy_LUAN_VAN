from .clip_encoder import get_encoder
from .content_recommender import load_embeddings
from app.repositories.catalog import active_products, serialize_product

def matches(product, filters):
    """The optional filters of the image search, with the same meaning as the catalogue's (exact attribute, price ceiling)."""
    return ((not filters.get('gender') or product.gender == filters['gender'])
            and (not filters.get('category') or product.category_id == filters['category'])
            and (not filters.get('color') or product.color == filters['color'])
            and (not filters.get('style') or product.style == filters['style'])
            and (not filters.get('max_price') or product.price <= filters['max_price']))

def image_search(db, image, k=12, filters=None):
    """Content-based retrieval only (CLIP image encoder → cosine with each product's image embedding); no CF, so never "Hybrid".
    Out-of-stock designs are left out as on every other list; equal scores fall back to the lower product id. `filters`
    (gender, category id, color, style, max_price) narrow the candidates before the comparison, so the k closest matches
    are taken among the designs the shopper asked for."""
    filters = filters or {}
    products = [p for p in active_products(db) if sum(v.stock for v in p.variants) and matches(p, filters)]
    if not products:
        return []   # nothing in stock matches the filters: an empty result, not a missing-embedding error
    vectors = load_embeddings(db, products, kind='image')
    if not vectors:
        return None
    query = get_encoder().image(image)
    vectors = {pid: vector for pid, vector in vectors.items() if vector.shape == query.shape}
    if not vectors:
        return None
    ranked = sorted(((p, float(query @ vectors[p.id])) for p in products if p.id in vectors), key=lambda pair: (-pair[1], pair[0].id))[:k]
    return [{'score': round(score, 5), **serialize_product(p), 'reason_code': 'similar_style'} for p, score in ranked]
