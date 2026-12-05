"""Shop search that forgives missing accents and capitals: "dam" finds "Đầm", "AO KHOAC" finds "Áo khoác".

Vietnamese shoppers often type without accents, and a plain SQL LIKE cannot fold them (SQLite's lower() does not even
know "Đ"). The text of the active designs is folded here in Python instead: about 260 short rows, read per search.

Folding makes different words look alike ("đỏ" red and "độ" degree both become "do", and every description says
"nhiệt độ thấp"), so the search goes in steps and stops at the first one that finds something:
  0. when the shopper typed accents, the design's own fields with the accents kept, the last word as the start of a word
     (search as you type, owner 23/11/2026: "đầ" is "đầm" half typed, not the folded "da" of "túi da");
  1. the design's own fields (name, colour, category, material, gender, style), every query word a whole word;
  2. the same fields, the words as the start of a word (a word still being typed: "khoa" → "khoác");
  3. and 4. the same two with the description added.
Designs whose name holds every word come first.
"""
import re
import unicodedata
from sqlalchemy import select
from app.models import Category, Product


def fold(text: str) -> str:
    """Lower case, accents removed, đ → d, punctuation as spaces: 'Đầm hoa Rosalie!' → 'dam hoa rosalie'."""
    text = unicodedata.normalize('NFD', (text or '').replace('đ', 'd').replace('Đ', 'D'))
    text = ''.join(ch for ch in text if unicodedata.category(ch) != 'Mn').lower()
    return ' '.join(re.findall(r'\w+', text))


def slugify(text: str, fallback: str = 'muc') -> str:
    """'Thu Đông 2026' -> 'thu-dong-2026': folded words joined by hyphens, at most 100 characters (collections, articles)."""
    return '-'.join(fold(text).split())[:100].strip('-') or fallback


def lower(text: str) -> str:
    """Lower case with the accents kept, punctuation as spaces: 'Đầm hoa Rosalie!' → 'đầm hoa rosalie'."""
    return ' '.join(re.findall(r'\w+', unicodedata.normalize('NFC', text or '').lower()))


def _typed(words: list[str], text: str) -> bool:
    """Every word but the last a whole word of `text`, the last one the start of a word (it may still be being typed)."""
    return all(re.search(r'(?:^|\s)' + re.escape(word) + (r'(?:\s|$)' if n < len(words) - 1 else ''), text) for n, word in enumerate(words))


def _has_all(words: list[str], folded: str, whole: bool) -> bool:
    end = r'(?:\s|$)' if whole else ''
    return all(re.search(r'(?:^|\s)' + re.escape(word) + end, folded) for word in words)


def match(db, query: str) -> tuple[set[int], set[int]] | None:
    """(ids of the designs found, ids among them whose name holds every word), or None when the query has no words."""
    words = fold(query).split()
    if not words:
        return None
    rows = db.execute(select(Product.id, Product.name, Product.color, Category.name, Product.material, Product.gender,
                             Product.style, Product.description)
                      .outerjoin(Category, Category.id == Product.category_id).where(Product.active.is_(True))).all()
    typed = lower(query).split()
    if typed and lower(query) == fold(query):
        # Typed without accents: try the fashion words with their accents first, as the AI search reads them ("dam" →
        # "đầm"), so "dam" no longer brings jeans named "xanh đậm". Nothing found that way: the accent-free match below.
        from app.ai.semantic_search import with_accents
        guess = with_accents(query)
        if guess != fold(query):
            typed = lower(guess).split()
    if typed and ' '.join(typed) != fold(query):       # accents typed or given back: honour them first (step 0)
        own = [(row[0], lower(row[1]), lower(' '.join(filter(None, row[1:7])))) for row in rows]
        found = {pid for pid, _, text in own if _typed(typed, text)}
        if found:
            return found, {pid for pid, name, _ in own if pid in found and _typed(typed, name)}
    texts = [(row[0], fold(row[1]), fold(' '.join(filter(None, row[1:7]))), fold(row[7])) for row in rows]
    for with_description in (False, True):
        for whole in (True, False):
            found = {pid for pid, _, own, description in texts
                     if _has_all(words, own + (' ' + description if with_description else ''), whole)}
            if found:
                return found, {pid for pid, name, _, _ in texts if pid in found and _has_all(words, name, whole)}
    return set(), set()
