"""The season a design is sold for: Xuân, Hạ, Thu, Đông or Quanh năm (all year).

A plain rule on the product name and material, not a model: the first rule that matches wins, words are matched whole
(so 'jumpsuit' is not a 'suit'), and anything the rules do not name (watches, bags, belts, most shoes) is 'Quanh năm'.
Used when a product is created without a season (seed, dataset import, admin form, CSV) and by scripts/assign_seasons.py;
the admin can change the result on any product.
"""
import re

SEASONS = ('Xuân', 'Hạ', 'Thu', 'Đông', 'Quanh năm')
ALL_YEAR = 'Quanh năm'

SUMMER_MATERIALS = ('linen', 'chiffon')
RULES = [
    # An evening gown is worn all year; 'dạ hội' must not fall through to the spring dresses below.
    (ALL_YEAR, ['dạ hội']),
    ('Hạ', ['kính mát', 'mũ lưỡi trai', 'dép', 'sandal', 'áo thun', 'short', 'quần lửng', 'maxi', 'trễ vai', 'bộ thể thao']),
    ('Thu', ['trench', 'blazer', 'bộ suit', 'áo denim', 'bomber', 'jeans', 'jegging', 'legging', 'quần dài', 'jogger']),
    ('Đông', ['áo len', 'áo nỉ', 'áo khoác', 'khoác lửng']),
    ('Xuân', ['đầm', 'áo kiểu', 'áo sơ mi', 'jumpsuit', 'áo dáng dài']),
]
PATTERNS = [(season, word, re.compile(r'(?<!\w)' + re.escape(word) + r'(?!\w)')) for season, words in RULES for word in words]

def season_rule(name, material=''):
    """(season, reason): the reason names the rule that decided, for the review CSV."""
    if (material or '').strip().lower() in SUMMER_MATERIALS:
        return 'Hạ', f'chất liệu {material.strip()}'
    text = ' '.join((name or '').lower().split())
    for season, word, pattern in PATTERNS:
        if pattern.search(text):
            return season, f'tên có “{word}”'
    return ALL_YEAR, 'không khớp quy tắc nào'

def guess_season(name, material=''):
    return season_rule(name, material)[0]
