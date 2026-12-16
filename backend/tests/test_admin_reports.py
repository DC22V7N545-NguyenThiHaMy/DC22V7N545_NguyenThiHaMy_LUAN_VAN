import io
import json
import zipfile
from xml.etree import ElementTree as ET

from sqlalchemy import delete, inspect, select, text

from app.core.database import SessionLocal
from app.models import ModelRun, Order, OrderEvent, ReturnRequest, Review, User
from app.services.admin import analytics

NS = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}


def read_sheet(response, name):
    assert response.status_code == 200, response.text[:500]
    assert response.headers['content-type'].endswith('.sheet')
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        book = ET.fromstring(archive.read('xl/workbook.xml'))
        assert [s.get('name') for s in book.findall('s:sheets/s:sheet', NS)] == [name]
        sheet = ET.fromstring(archive.read('xl/worksheets/sheet1.xml'))
    return [[cell.findtext('s:is/s:t', cell.findtext('s:v', '', NS), NS) for cell in row]
            for row in sheet.findall('s:sheetData/s:row', NS) if int(row.get('r')) >= 5]


def test_full_workbook_keeps_transaction_open_without_alembic_marker():
    from app.services.admin.reports import ReportOptions, report_xlsx
    from app.services.accounts.permissions import KEYS

    with SessionLocal() as db:
        connection = db.connection()
        transaction = db.get_transaction()
        if inspect(connection).has_table('alembic_version'):
            db.execute(text('DROP TABLE alembic_version'))
        try:
            data = report_xlsx(db, '', ReportOptions(), set(KEYS))
            assert transaction.is_active and db.get_transaction() is transaction
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                book = ET.fromstring(archive.read('xl/workbook.xml'))
                sheets = {sheet.get('name') for sheet in book.findall('s:sheets/s:sheet', NS)}
                assert {'Sản phẩm', 'Sự kiện gợi ý'} <= sheets
        finally:
            db.rollback()


def test_saved_evaluation_config_compares_matching_fields():
    from app.ai.hybrid_recommender import get_alpha
    from app.ai.model_config import get_config
    from app.core.config import settings
    from app.services.recommendation.methodology import describe

    with SessionLocal() as db:
        live = describe(db)['serving']
        config = get_config(db)
        retained = ('engine', 'gamma', 'markov_weight', 'text_weight', 'image_weight', 'cold_ramp')
        result = {'alpha': get_alpha(db), 'results': [{'k': 10}], 'run_info': {
            'catalog': live['catalog'], 'clip_model': settings.clip_model,
            'config': {key: config[key] for key in retained},
            'snapshot': {'last_id': live['interactions_last_id']},
        }}
        run = ModelRun(kind='evaluate', status='completed', result=json.dumps(result))
        db.add(run)
        db.flush()

        stage = next(stage for stage in describe(db)['stages'] if stage['key'] == 'evaluate')
        assert stage['status'] == 'ok'

        result['run_info']['config']['image_weight'] = (config['image_weight'] + 0.5) % 1
        run.result = json.dumps(result)
        db.flush()
        stage = next(stage for stage in describe(db)['stages'] if stage['key'] == 'evaluate')
        assert stage['status'] == 'warn' and 'cấu hình' in stage['detail']


def test_workbook_uses_only_the_requested_table_and_filters(admin, monkeypatch):
    def unexpected_summary(*args):
        raise AssertionError('A scoped report should not calculate the dashboard summary')

    monkeypatch.setattr(analytics, 'shop_analytics', unexpected_summary)
    url = '/api/admin/report.xlsx'
    result = admin.get(url, params={'kind': 'products', 'category': 'Đầm & váy', 'q': 'elise'})
    rows = read_sheet(result, 'Sản phẩm')
    assert rows[0][2] == 'Danh mục'
    assert len(rows) == 2 and rows[1][1:3] == ['Đầm midi sơ mi Élise', 'Đầm & váy']
    assert 'hyma-products-' in result.headers['content-disposition']
    empty = read_sheet(admin.get(url, params={'kind': 'orders', 'start': '2000-01-01', 'end': '2000-01-02'}), 'Đơn hàng')
    assert len(empty) == 1
    receipts = read_sheet(admin.get(url, params={'kind': 'receipts'}), 'Phiếu nhập')
    assert any(row[-2] == 'có' and row[-1].startswith('Tồn đầu kỳ') for row in receipts[1:])
    assert admin.get(url, params={'kind': 'secrets'}).status_code == 404


def test_category_parent_and_child_have_their_own_rows(admin):
    root = '/api/admin/taxonomy/categories'
    parent = admin.post(root, json={'name': 'Nhóm Excel QA'}).json()['id']
    child = admin.post(root, json={'name': 'Danh mục Excel QA', 'parent_id': parent}).json()['id']
    try:
        url = '/api/admin/report.xlsx'
        categories = read_sheet(admin.get(url, params={'kind': 'categories', 'group': parent}), 'Danh mục')
        assert {r[1] for r in categories[1:]} == {'Nhóm Excel QA', 'Danh mục Excel QA'}
        parents = read_sheet(admin.get(url, params={'kind': 'categories', 'tab': 'cha', 'group': parent}), 'Danh mục')
        children = read_sheet(admin.get(url, params={'kind': 'categories', 'tab': 'con', 'group': parent}), 'Danh mục')
        assert parents[1][1:4] == ['Nhóm Excel QA', 'Danh mục cha', '']
        assert children[1][1:4] == ['Danh mục Excel QA', 'Danh mục con', 'Nhóm Excel QA']
        assert len(parents) == len(children) == 2
    finally:
        admin.delete(f'{root}/{child}')
        admin.delete(f'{root}/{parent}')


def test_review_workbooks_follow_the_overview_and_public_tabs(admin):
    with SessionLocal() as db:
        customer = User(full_name='Khách kiểm thử Excel', email='xlsx-review@example.test', password_hash='unused', role='user')
        db.add(customer)
        db.flush()
        review = Review(user_id=customer.id, product_id=1, rating=4, comment='Đánh giá kiểm thử XLSX', status='published')
        db.add(review)
        db.commit()
        review_id, customer_id = review.id, customer.id
    try:
        url = '/api/admin/report.xlsx'
        public = read_sheet(admin.get(url, params={'kind': 'reviews', 'tab': 'da-cong-khai'}), 'Đánh giá khách hàng')
        overview = read_sheet(admin.get(url, params={'kind': 'reviews', 'tab': 'tong-quan'}), 'Tổng quan đánh giá')
        assert any('Đánh giá kiểm thử XLSX' in row for row in public[1:])
        assert {row[6] for row in public[1:]} == {'Đã công khai'}
        assert int(overview[1][1]) == len(public) - 1
    finally:
        with SessionLocal() as db:
            db.execute(delete(Review).where(Review.id == review_id))
            db.execute(delete(User).where(User.id == customer_id))
            db.commit()


def test_statistics_workbooks_match_selected_panel_and_metrics(admin):
    params = {'kind': 'statistics', 'start': '2000-01-01', 'end': '2000-01-02'}
    url = '/api/admin/report.xlsx'
    custom = read_sheet(admin.get(url, params={**params, 'panel': 'tuy-chinh', 'q': 'orders,goods_revenue,unknown'}), 'Báo cáo tùy chỉnh')
    assert custom[1:] == [['Đơn chưa hủy', '0', 'đơn'], ['Doanh thu gộp', '0', 'đ']]
    category = read_sheet(admin.get(url, params={**params, 'panel': 'danh-muc'}), 'Thống kê danh mục')
    assert category == [['Danh mục', 'Đã bán', 'Doanh thu gộp']]
    revenue = read_sheet(admin.get(url, params={**params, 'panel': 'doanh-thu'}), 'Thống kê doanh thu')
    assert revenue[0] == ['Ngày', 'Doanh thu thuần (đ)', 'Hoàn tiền mô phỏng (đ)', 'Số đơn']
    recommendation = read_sheet(admin.get(url, params={'kind': 'statistics', 'panel': 'goi-y-ai', 'days': 7}), 'Hiệu quả đề xuất AI')
    assert {row[0] for row in recommendation[1:]} == {'Doanh thu từ đề xuất', 'Lượt hiển thị', 'Lượt nhấp', 'CTR'}


def test_payment_and_return_workbooks_use_recorded_events_and_return_statuses(admin):
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == 'myy@hyma.vn'))
        orders = [Order(user_id=user.id, full_name=user.full_name, phone='0901234567', address='Địa chỉ thử nghiệm',
                        total_amount=500_000, payment_method='payos', status=status, payment_status=state)
                  for status, state in [('Đã hủy', 'Chờ thanh toán'), ('Đã hủy', 'Chờ thanh toán'),
                                        ('Đã hủy', 'Đã thanh toán'), ('Đã giao', 'Đã thanh toán')]]
        orders[0].events = [OrderEvent(status='Đã hủy', note='Quá hạn thanh toán 30 phút: đơn tự hủy.')]
        orders[1].events = [OrderEvent(status='Đã hủy', note='Khách hủy đơn.')]
        db.add_all(orders)
        db.flush()
        ids = [order.id for order in orders]
        requests = [ReturnRequest(order_id=ids[3], user_id=user.id, kind=kind, reason='loi', status='Đã nhận hàng trả', refund_amount=100_000)
                    for kind in ('refund', 'exchange')]
        db.add_all(requests)
        db.flush()
        refund_id, exchange_id = [str(r.id) for r in requests]
        db.commit()
    try:
        url = '/api/admin/report.xlsx'
        failures = read_sheet(admin.get(url, params={'kind': 'transactions', 'tab': 'that-bai'}), 'Giao dịch')
        assert [(row[0], row[5]) for row in failures[1:] if int(row[0]) in ids] == [(str(ids[0]), 'Hết hạn thanh toán')]
        pending = read_sheet(admin.get(url, params={'kind': 'returns', 'tab': 'cho-hoan-tien'}), 'Đổi trả và hoàn tiền')
        assert refund_id in {r[0] for r in pending[1:]} and exchange_id not in {r[0] for r in pending[1:]}
        refunds = read_sheet(admin.get(url, params={'kind': 'transactions', 'tab': 'hoan-tien'}), 'Hoàn tiền')
        assert any(r[0] == str(ids[3]) and r[1].startswith(f'#{refund_id} ·') and r[3] == 'Đang xử lý hoàn tiền' for r in refunds[1:])
        assert any(r[0] == str(ids[2]) and r[3] == 'Cần hoàn tiền' for r in refunds[1:])
    finally:
        with SessionLocal() as db:
            db.execute(delete(ReturnRequest).where(ReturnRequest.order_id.in_(ids)))
            db.execute(delete(OrderEvent).where(OrderEvent.order_id.in_(ids)))
            db.execute(delete(Order).where(Order.id.in_(ids)))
            db.commit()
