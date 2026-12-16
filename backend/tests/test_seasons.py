from app.services.catalog.seasons import ALL_YEAR, SEASONS, guess_season, season_rule

def test_rule_names_each_season():
    assert guess_season('Áo thun nữ hồng · 10567', 'Cotton') == 'Hạ'
    assert guess_season('Kính mát nam đen · 1234', 'Chất liệu tổng hợp') == 'Hạ'
    assert guess_season('Dép xỏ ngón nữ', 'Chất liệu tổng hợp') == 'Hạ'
    assert guess_season('Áo blazer Linen', 'Linen') == 'Hạ'                 # the material decides before the name
    assert guess_season('Quần jeans Urban', 'Denim') == 'Thu'
    assert guess_season('Áo trench xanh Ciel', 'Cotton') == 'Thu'
    assert guess_season('Áo khoác lửng nữ trắng · 58507', 'Vải dệt') == 'Đông'
    assert guess_season('Áo len nam xám · 11078', 'Vải dệt') == 'Đông'
    assert guess_season('Đầm hoa Rosalie', 'Viscose') == 'Xuân'
    assert guess_season('Áo sơ mi nữ tím · 43226', 'Cotton') == 'Xuân'
    assert guess_season('Đồng hồ nam bạc · 5', 'Chất liệu tổng hợp') == ALL_YEAR
    assert guess_season('Giày cao gót Fleur', 'Vải dệt') == ALL_YEAR

def test_rule_matches_whole_words_only():
    # 'jumpsuit' holds 'suit' and 'Đầm dạ hội' holds 'đầm'; neither may be read as the shorter word.
    assert guess_season('Jumpsuit nữ đen · 57078', 'Vải dệt') == 'Xuân'
    assert guess_season('Bộ suit Gentleman', 'Wool blend') == 'Thu'
    assert guess_season('Đầm dạ hội Ruby', 'Satin') == ALL_YEAR
    assert guess_season('Quần thể thao nam xám', 'Vải dệt') == ALL_YEAR       # 'bộ thể thao' is summer, plain sportswear is not
    assert guess_season('Áo thunder', 'Cotton') == ALL_YEAR

def test_rule_explains_itself():
    season, rule = season_rule('Mũ lưỡi trai unisex', 'Cotton')
    assert season == 'Hạ' and 'mũ lưỡi trai' in rule
    assert season_rule('Ví gấp nữ', '')[0] in SEASONS
