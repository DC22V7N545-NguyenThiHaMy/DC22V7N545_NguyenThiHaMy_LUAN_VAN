"""Admin backlog round L, part 4 (plan 2026-12-05-admin-l4-site-content): the shop's editable words and pictures (#22)
and the journal articles (#23)."""
import json
import secrets

from PIL import Image
from sqlalchemy import create_engine, inspect, text

from app.core.config import ROOT
from app.core.database import Base
from app.routes.shop import catalog as storefront
from app.services.content.articles import SEED
from app.core.migrations import upgrade_database

DEFAULT = json.loads((ROOT / 'app/services/content/site_content_default.json').read_text(encoding='utf-8'))


def test_new_endpoints_are_admin_only(user):
    for method, path in [('get', '/api/admin/site-content'), ('put', '/api/admin/site-content'), ('post', '/api/admin/site-content/reset'),
                         ('get', '/api/admin/articles'), ('post', '/api/admin/articles'), ('put', '/api/admin/articles/1'),
                         ('delete', '/api/admin/articles/1'), ('post', '/api/admin/articles/1/publish'), ('put', '/api/admin/article-categories')]:
        assert getattr(user, method)(path).status_code == 403, path


def test_site_content_defaults_save_check_links_and_reset(admin, client):
    assert client.get('/api/site-content').json() == DEFAULT  # what the shop always showed
    content = json.loads(json.dumps(DEFAULT))
    content['ticker'][0] = {'label': '  Giảm 20%   cho đơn đầu  ', 'href': '/san-pham?sale=true'}
    content['slides'] = content['slides'][:1]
    content['slides'][0]['title'] = 'Mùa lễ hội'
    saved = admin.put('/api/admin/site-content', json=content)
    assert saved.status_code == 200, saved.text
    shown = client.get('/api/site-content').json()
    assert shown['ticker'][0]['label'] == 'Giảm 20% cho đơn đầu' and len(shown['slides']) == 1 and shown['footer_policies'] == DEFAULT['footer_policies']
    for bad in ['javascript:alert(1)', '//evil.example/x', 'https://evil.example', '/a"onmouseover="x', '']:
        broken = json.loads(json.dumps(content)); broken['ticker'][1]['href'] = bad
        assert admin.put('/api/admin/site-content', json=broken).status_code == 422, bad
    for bad in ['https://evil.example/a.jpg', '/static/../app.jpg', '/static/images/a.svg']:
        broken = json.loads(json.dumps(content)); broken['slides'][0]['image'] = bad
        assert admin.put('/api/admin/site-content', json=broken).status_code == 422, bad
    too_few = json.loads(json.dumps(content)); too_few['footer_policies'] = too_few['footer_policies'][:2]
    assert admin.put('/api/admin/site-content', json=too_few).status_code == 422
    assert any(e['area'] == 'content' and 'dải thông báo' in e['summary'] for e in admin.get('/api/admin/audit').json())
    assert admin.post('/api/admin/site-content/reset').json() == DEFAULT
    assert client.get('/api/site-content').json() == DEFAULT


def test_a_banner_picture_counts_as_used_in_the_media_library(admin):
    name = f'test-{secrets.token_hex(6)}.jpg'
    path = ROOT / 'app/static/uploads' / name
    Image.new('RGB', (8, 8)).save(path, 'JPEG')
    try:
        content = json.loads(json.dumps(DEFAULT)); content['slides'][0]['image'] = '/static/uploads/' + name
        assert admin.put('/api/admin/site-content', json=content).status_code == 200
        item = next(i for i in admin.get('/api/admin/media').json() if i['path'] == '/static/uploads/' + name)
        assert any('Banner' in use for use in item['uses'])
        assert admin.delete('/api/admin/media', params={'path': '/static/uploads/' + name}).status_code == 409
    finally:
        admin.post('/api/admin/site-content/reset')
        path.unlink(missing_ok=True)


def test_the_first_three_articles_are_in_the_table_word_for_word(client):
    assert not hasattr(storefront, 'ARTICLES')  # one copy: services/content/articles.py
    listed = client.get('/api/journal').json()
    assert [a['slug'] for a in listed][-3:] == list(SEED)
    for slug, item in SEED.items():
        article = client.get(f'/api/journal/{slug}').json()
        assert set(article) == {'slug', 'title', 'category', 'image', 'minutes', 'intro', 'sections', 'cta', 'href'}
        assert article['title'] == item['title'] and article['intro'] == item['intro'] and article['href'] == item['href']
        assert article['sections'] == [list(s) for s in item['sections']]


def article_payload(**extra):
    return {'title': 'Mặc len thế nào cho đẹp', 'category': 'Chăm sóc tủ đồ', 'image': 'journal-care.jpg', 'minutes': 3,
            'intro': 'Len ấm và mềm, nhưng cần được giặt và cất đúng cách để giữ phom.',
            'sections': [{'heading': 'Giặt tay nước lạnh', 'text': '<script>alert(1)</script> Ngâm nhẹ, không vắt xoắn.'}],
            'cta': 'Xem áo len', 'href': '/san-pham?q=len', **extra}


def test_articles_are_drafts_until_published(admin, client):
    made = admin.post('/api/admin/articles', json=article_payload())
    assert made.status_code == 201, made.text
    draft = made.json()
    assert draft['status'] == 'draft' and draft['slug'] == 'mac-len-the-nao-cho-dep' and draft['created_by_name']
    assert client.get(f'/api/journal/{draft["slug"]}').status_code == 404
    assert not any(a['slug'] == draft['slug'] for a in client.get('/api/journal').json())
    # Same title again: a suffix; a slug another article has: 409.
    second = admin.post('/api/admin/articles', json=article_payload()).json()
    assert second['slug'] == 'mac-len-the-nao-cho-dep-2'
    assert admin.put(f'/api/admin/articles/{second["id"]}', json=article_payload(slug=draft['slug'])).status_code == 409
    # Publish: on the shop, first; the text is stored as text.
    assert admin.post(f'/api/admin/articles/{draft["id"]}/publish').json()['status'] == 'published'
    assert client.get('/api/journal').json()[0]['slug'] == draft['slug']
    shown = client.get(f'/api/journal/{draft["slug"]}').json()
    assert shown['sections'] == [['Giặt tay nước lạnh', '<script>alert(1)</script> Ngâm nhẹ, không vắt xoắn.']]
    # Edit keeps the slug when it is sent back; take it down again.
    edited = admin.put(f'/api/admin/articles/{draft["id"]}', json=article_payload(slug=draft['slug'], title='Mặc len thế nào cho đẹp và bền'))
    assert edited.json()['slug'] == draft['slug'] and edited.json()['published_at'] == admin.post(f'/api/admin/articles/{draft["id"]}/publish').json()['published_at']
    assert admin.post(f'/api/admin/articles/{draft["id"]}/unpublish').json()['status'] == 'draft'
    assert client.get(f'/api/journal/{draft["slug"]}').status_code == 404
    assert admin.post(f'/api/admin/articles/{draft["id"]}/erase').status_code == 404
    # Bad input.
    assert admin.post('/api/admin/articles', json=article_payload(href='javascript:alert(1)')).status_code == 422
    assert admin.post('/api/admin/articles', json=article_payload(image='khong-co-anh.jpg')).status_code == 422
    assert admin.post('/api/admin/articles', json=article_payload(image='../.env')).status_code == 422
    assert admin.post('/api/admin/articles', json=article_payload(slug='Có Dấu')).status_code == 422
    assert admin.post('/api/admin/articles', json=article_payload(sections=[])).status_code == 422
    # A topic renamed on every article that has it.
    renamed = admin.put('/api/admin/article-categories', json={'name': 'Chăm sóc tủ đồ', 'new_name': 'Giữ đồ bền lâu'}).json()
    assert renamed['renamed'] >= 3 and not any(a['category'] == 'Chăm sóc tủ đồ' for a in admin.get('/api/admin/articles').json())
    admin.put('/api/admin/article-categories', json={'name': 'Giữ đồ bền lâu', 'new_name': 'Chăm sóc tủ đồ'})
    assert admin.put('/api/admin/article-categories', json={'name': 'Không có', 'new_name': 'Gì đó'}).status_code == 404
    for made_id in (draft['id'], second['id']):
        assert admin.delete(f'/api/admin/articles/{made_id}').status_code == 200
    assert any(e['area'] == 'content' and 'Đăng bài' in e['summary'] for e in admin.get('/api/admin/audit').json())
    assert len(client.get('/api/journal').json()) == 3


def test_revision_adds_the_articles_table_to_an_existing_database(tmp_path):
    old = create_engine('sqlite:///' + (tmp_path / 'l4.db').as_posix())
    Base.metadata.create_all(old)
    with old.begin() as connection:
        connection.execute(text('DROP TABLE articles'))
    upgrade_database(old)
    upgrade_database(old)  # idempotent
    assert 'articles' in set(inspect(old).get_table_names())
