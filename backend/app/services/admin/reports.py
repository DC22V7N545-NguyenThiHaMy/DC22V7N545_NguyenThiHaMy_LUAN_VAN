"""Excel worksheets for the dashboard and the individual administration pages."""
import json
from collections import Counter, defaultdict
from dataclasses import dataclass, replace
from datetime import date, datetime, timedelta
from unicodedata import combining, normalize

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import aliased

from app import models as m
from app.services.commerce.order_status import ORDERS_TO_SHIP, ORDER_TRANSITIONS, order_status_label
from app.repositories.interactions import shopper_only
from app.services.admin import analytics
from app.services.accounts import audit
from app.services.inventory import stock as inventory, suppliers
from app.services.catalog import media
from app.services.content import pages, site_content, store_settings
from app.services.commerce import points, warranty
from app.services.admin.ops import order_totals
from app.core.local_time import OFFSET, day_start_utc, local_today
from app.services.admin.segments import SEGMENTS, segments_of
from app.core.xlsx import Sheet, workbook


@dataclass
class ReportOptions:
    days: int = 30
    tab: str = ''
    panel: str = ''
    start: date | None = None
    end: date | None = None
    low: int = 5
    supplier_id: int | None = None
    group: int = 0
    category: str = ''
    brand: str = ''
    season: str = ''
    style: str = ''
    color: str = ''
    gender: str = ''
    clip: str = ''
    q: str = ''
    price_min: int | None = None
    price_max: int | None = None
    product_id: int | None = None

    def bounds(self):
        end = self.end or local_today()
        start = self.start or end - timedelta(days=self.days - 1)
        return day_start_utc(start), day_start_utc(end + timedelta(days=1))


def _plain(value):
    return ''.join(c for c in normalize('NFD', value.lower().replace('đ', 'd')) if not combining(c))


def _local(value):
    return datetime.fromisoformat(value) + OFFSET if value else None


def _sheet(name, fields, rows, subtitle='Giờ Việt Nam (UTC+7)'):
    headers, formats = zip(*[(header, fmt) for header, fmt, *_ in fields])
    return Sheet(name, headers, rows, formats, subtitle)


def _query(db, name, fields, statement, subtitle='Giờ Việt Nam (UTC+7)'):
    def rows():
        yield from db.execute(statement.execution_options(yield_per=2000))
    return _sheet(name, fields, _local_rows(rows()), subtitle)


def _local_rows(rows):
    return (tuple(value + OFFSET if isinstance(value, datetime) else value for value in row) for row in rows)


def _select(db, name, fields, order, *conditions, subtitle='Giờ Việt Nam (UTC+7)'):
    return _query(db, name, fields, select(*(col for _, _, col in fields)).where(*conditions).order_by(order), subtitle)


def _accounts(db, options, segmented=False):
    U = m.User
    totals = order_totals(db)
    at = m.now()
    filters = {'that': (U.role == 'user', U.simulated.is_(False)), 'mo-phong': (U.simulated.is_(True),),
               'quan-tri': (U.role == 'admin',)}
    conditions = (U.role == 'user',) if segmented else filters.get(options.tab, ())
    rows = []
    for uid, name, email, role, simulated, created in db.execute(
        select(U.id, U.full_name, U.email, U.role, U.simulated, U.created_at).where(*conditions).order_by(U.id)
    ):
        kept, spent, latest = totals.get(uid, (0, 0, None))
        groups = segments_of(kept, spent, latest, at) if role == 'user' else ()
        if segmented and options.tab in SEGMENTS and options.tab not in groups:
            continue
        role_label = {'user': 'Khách hàng', 'admin': 'Quản trị viên'}.get(role, 'Chờ xét duyệt')
        rows.append((uid, name, email, role_label,
                     simulated, created + OFFSET, kept, spent, latest + OFFSET if latest else None,
                     ', '.join(label for key, label in SEGMENTS.items() if key in groups)))
    return _sheet('Phân nhóm khách hàng' if segmented else 'Người dùng',
                  [('ID', 'id'), ('Họ tên', 'text'), ('Email', 'text'), ('Vai trò', 'text'), ('Mô phỏng', 'center'),
                   ('Ngày đăng ký', 'datetime'), ('Đơn hợp lệ', 'count'), ('Chi tiêu (đ)', 'money'),
                   ('Mua gần nhất', 'datetime'), ('Nhóm khách', 'text')], rows)


def _orders(db, options, transactions=False):
    O, U = m.Order, m.User
    status = {'cho-giao': ORDERS_TO_SHIP, 'cho-xac-nhan': ('Chờ xác nhận',), 'da-xac-nhan': ('Đã xác nhận',),
              'dang-chuan-bi': ('Đang chuẩn bị',), 'dang-giao': ('Đang giao',), 'da-giao': ('Đã giao',),
              'giao-that-bai': ('Giao hàng thất bại',), 'da-huy': ('Đã hủy',)}
    cancelled = O.status == 'Đã hủy'
    paid = O.payment_status == 'Đã thanh toán'
    cod = func.coalesce(func.nullif(O.payment_method, ''), 'cod') == 'cod'
    if transactions:
        if options.tab == 'hoan-tien':
            return _payment_refunds(db)
        E = m.OrderEvent
        expired = select(E.id).where(E.order_id == O.id, E.status == 'Đã hủy', E.note.startswith('Quá hạn thanh toán ')).exists()
        unsuccessful = select(E.id).where(E.order_id == O.id, E.status == 'Thanh toán chưa thành công').exists()
        failed = ~paid & ~cod & or_(expired, unsuccessful)
        conditions = {'da-thu': (paid,), 'cho-thanh-toan': (~cancelled, ~paid, ~cod, ~failed), 'that-bai': (failed,),
                      'thu-khi-giao': (~cancelled, ~paid, cod), 'da-huy': (cancelled,)}.get(options.tab, ())
        payment_state = case((failed & expired, 'Hết hạn thanh toán'), (failed, 'Thanh toán chưa thành công'), else_=O.payment_status)
        payment_record = (select(E.note).where(E.order_id == O.id, E.status == 'Đã thanh toán')
                          .order_by(E.created_at, E.id).limit(1).scalar_subquery())
        fields = [('ID đơn', 'id', O.id), ('Khách hàng', 'text', O.full_name), ('Phương thức', 'text', O.payment_method),
                  ('Mã liên kết payOS', 'text', case((O.payment_method == 'payos', O.payment_ref))),
                  ('Chứng từ thanh toán', 'text', payment_record), ('Trạng thái thanh toán', 'text', payment_state), ('Tổng tiền (đ)', 'money', O.total_amount),
                  ('Trạng thái đơn', 'text', O.status), ('Ngày đặt', 'datetime', O.created_at), ('Mô phỏng', 'center', U.simulated)]
        return _query(db, 'Giao dịch', fields, select(*(col for _, _, col in fields)).select_from(O)
                      .join(U, O.user_id == U.id).where(*conditions).order_by(O.id), 'Giờ Việt Nam (UTC+7)')
    conditions = []
    if options.tab in status:
        conditions.append(O.status.in_(status[options.tab]))
    elif options.tab == 'chuyen-khoan':
        conditions.extend((~cancelled, O.payment_status == 'Chờ xác nhận chuyển khoản'))
    if options.start:
        conditions.append(O.created_at >= day_start_utc(options.start))
    if options.end:
        conditions.append(O.created_at < day_start_utc(options.end + timedelta(days=1)))
    headers = [*analytics.EXPORTS['orders'][0], 'Mô phỏng']
    formats = (*analytics.SHEET_FORMATS['orders'], 'center')
    return Sheet('Đơn hàng', headers, _local_rows(analytics.order_export_rows(db, *conditions, include_simulated=True)),
                 formats, 'Đơn hàng theo bộ lọc đã chọn | Giờ Việt Nam (UTC+7)')


def _products(db, options):
    P, V = m.Product, m.ProductVariant
    shown = V.hidden.is_(False)
    conditions = []
    if options.tab != 'all':
        conditions.append(P.active.is_(options.tab != 'ngung-ban'))
    if options.tab == 'sap-het':
        stock = select(func.coalesce(func.sum(V.stock), 0)).where(shown, V.product_id == P.id).scalar_subquery()
        conditions.append(stock <= options.low)
    elif options.tab == 'het-size':
        conditions.extend((P.variants.any(shown & (V.stock == 0)), P.variants.any(shown & (V.stock > 0))))
    if options.tab != 'ngung-ban':
        for value, column in [(options.category, m.Category.name), (options.brand, m.Brand.name), (options.season, P.season),
                              (options.style, P.style), (options.color, P.color), (options.gender, P.gender)]:
            if value:
                conditions.append(column == value)
        # The list's "Khoảng giá" filter (plan 2026-12-09-admin-reference-ui): the listed selling price, both ends included.
        if options.price_min is not None:
            conditions.append(P.price >= options.price_min)
        if options.price_max is not None:
            conditions.append(P.price <= options.price_max)
        if options.tab == 'clip' or options.clip:
            from app.ai.content_recommender import load_embeddings
            from app.repositories.catalog import active_products

            products = active_products(db)
            valid = load_embeddings(db, products)
            saved = set(db.scalars(select(m.ProductEmbedding.product_id)))
            states = {p.id: ('ok' if p.id in valid else 'stale' if p.id in saved else 'missing') for p in products}
            conditions.append(P.id.in_([pid for pid, state in states.items() if (options.tab != 'clip' or state != 'ok')
                                        and (not options.clip or state == options.clip)]))
    rows = analytics.product_export_rows(db, *conditions, shown_stock=True)
    if options.q and options.tab != 'ngung-ban':
        needle = _plain(options.q.strip())
        rows = (r for r in rows if needle in _plain(f'{r[1]} {r[2]} {"Mùa " if r[8] != "Quanh năm" else ""}{r[8]} {r[3]}'))
    return Sheet('Sản phẩm', analytics.EXPORTS['products'][0], rows, analytics.SHEET_FORMATS['products'],
                 'Danh sách sản phẩm và tồn kho của các size đang hiển thị')


def _taxonomy(db, options, brands=False):
    T = m.Brand if brands else m.Category
    fk = m.Product.brand_id if brands else m.Product.category_id
    live = func.sum(case((m.Product.active.is_(True), 1), else_=0))
    archived = func.sum(case((m.Product.active.is_(False), 1), else_=0))
    counts = select(fk.label('id'), live.label('live'), archived.label('archived')).group_by(fk).subquery()
    fields = [('ID', 'id', T.id), ('Tên', 'text', T.name), ('Mô tả', 'text', T.description),
              ('Đang bán', 'count', func.coalesce(counts.c.live, 0)), ('Đã ngừng bán', 'count', func.coalesce(counts.c.archived, 0))]
    conditions = []
    parent = aliased(m.Category)
    if not brands:
        child = aliased(m.Category)
        has_children = select(child.id).where(child.parent_id == T.id).exists()
        missing_parent = T.parent_id.is_(None)
        if options.tab == 'cha':
            conditions.extend((missing_parent, has_children))
        elif options.tab == 'con':
            conditions.append(T.parent_id.is_not(None))
        elif options.tab == 'doc-lap':
            conditions.extend((missing_parent, ~has_children))
        if options.group == -1:
            conditions.extend((missing_parent, ~has_children))
        elif options.group:
            conditions.append((T.id == options.group) | (T.parent_id == options.group))
        fields[2:2] = [('Cấp danh mục', 'text', case((~missing_parent, 'Danh mục con'), (has_children, 'Danh mục cha'), else_='Chưa có nhóm')),
                       ('Danh mục cha', 'text', parent.name)]
    query = select(*(col for _, _, col in fields)).select_from(T).outerjoin(counts, counts.c.id == T.id)
    if not brands:
        query = query.outerjoin(parent, parent.id == T.parent_id)
    return _query(db, 'Thương hiệu' if brands else 'Danh mục', fields, query.where(*conditions).order_by(T.name, T.id))


def _variants(db, options, stock=False):
    V, P = m.ProductVariant, m.Product
    fields = [('ID sản phẩm', 'id', P.id), ('Sản phẩm', 'text', P.name), ('ID biến thể', 'id', V.id), ('Size', 'center', V.size),
              ('Màu', 'text', V.color), ('Tồn kho', 'count', V.stock)]
    conditions = [P.active.is_(True), V.hidden.is_(False)]
    if options.tab == 'het-hang':
        conditions.append(V.stock == 0)
    elif options.tab == 'con-it':
        conditions.append(V.stock.between(1, 2))
    statement = select(*(col for _, _, col in fields)).join(P, V.product_id == P.id).where(*conditions).order_by(P.id, V.id)
    return _query(db, 'Tồn kho' if stock else 'Biến thể sản phẩm', fields, statement)


def _slips(db, options, kind):
    if kind == 'receipts':
        R, I = m.StockReceipt, m.StockReceiptItem
        stamp, slip_id = R.received_at, I.receipt_id
        detail = [('Số lượng', 'count', I.quantity), ('Nhà cung cấp', 'text', R.supplier_name), ('Người nhận hàng', 'text', R.received_by_name),
                  ('Giá nhập (đ)', 'money', R.cost_price),
                  ('Giá bán (đ)', 'money', R.sale_price), ('Mô phỏng', 'center', R.simulated)]
        name = 'Phiếu nhập'
    elif kind == 'issues':
        R, I = m.StockIssue, m.StockIssueItem
        stamp, slip_id = R.issued_at, I.issue_id
        detail = [('Số lượng', 'count', I.quantity), ('Lý do', 'text', case(inventory.ISSUE_REASONS, value=R.reason, else_=R.reason))]
        name = 'Phiếu xuất'
    else:
        R, I = m.Stocktake, m.StocktakeItem
        stamp, slip_id = R.counted_at, I.stocktake_id
        detail = [('Tồn hệ thống', 'count', I.expected), ('Đã đếm', 'count', I.counted), ('Chênh lệch', 'count', I.counted - I.expected)]
        name = 'Kiểm kê'
    fields = [('ID phiếu', 'id', R.id), ('Thời điểm', 'datetime', stamp), ('ID sản phẩm', 'id', R.product_id),
              ('Sản phẩm', 'text', m.Product.name), ('Người lập', 'text', R.created_by_name), ('Size', 'center', I.size),
              *detail, ('Ghi chú', 'text', R.note)]
    query = select(*(col for _, _, col in fields)).select_from(R).join(m.Product, m.Product.id == R.product_id).outerjoin(I, slip_id == R.id)
    if options.start or options.end:
        since, until = options.bounds()
        query = query.where(stamp >= since, stamp < until)
    if kind == 'receipts' and options.supplier_id:
        query = query.where(R.supplier_id == options.supplier_id)
    return _query(db, name, fields, query.order_by(stamp.desc(), R.id.desc(), I.id))


def _movements(db, options):
    kinds = {'nhap': ('receipt', 'Nhập kho'), 'ban': ('sale', 'Bán ra'), 'tra': ('return', 'Hủy đơn, trả kho'),
             'xuat': ('issue', 'Xuất kho'), 'kiem-ke': ('stocktake', 'Kiểm kê')}
    labels = dict(kinds.values())
    since, until = options.bounds() if options.start or options.end else (datetime.min + OFFSET, datetime.max - OFFSET)
    kind = kinds.get(options.tab, (None,))[0]
    rows, _ = inventory.stock_movements(db, since, until, limit=None)
    return _sheet('Biến động kho', [('Thời điểm', 'datetime'), ('Sản phẩm', 'text'), ('Size', 'center'), ('Thay đổi', 'count'),
                                   ('Loại', 'text'), ('Chứng từ', 'text'), ('Người thực hiện', 'text'), ('Ghi chú', 'text'), ('Mô phỏng', 'center')],
                  ((_local(r['at']), r['product_name'], r['size'], r['change'], labels[r['kind']], r['ref'], r['by'], r['note'], r['simulated'])
                   for r in rows if kind is None or r['kind'] == kind))


def _payment_refunds(db):
    from app.services.commerce.returns import OPEN

    R, O, U = m.ReturnRequest, m.Order, m.User
    def rows():
        requests = (select(R.order_id, R.id, U.full_name, R.status, R.refund_amount)
                    .join(U, R.user_id == U.id).where(R.kind == 'refund', R.status.in_((*OPEN, 'Đã hoàn tiền')))
                    .order_by(R.created_at.desc(), R.id.desc()))
        for order_id, request_id, customer, status, amount in db.execute(requests):
            label = 'Đã hoàn tiền (mô phỏng)' if status == 'Đã hoàn tiền' else 'Đang xử lý hoàn tiền'
            yield order_id, f'#{request_id} · {status}', customer, label, amount
        cancelled = select(O.id, O.full_name, O.total_amount).where(O.status == 'Đã hủy', O.payment_status == 'Đã thanh toán').order_by(O.created_at.desc(), O.id.desc())
        for order_id, customer, amount in db.execute(cancelled):
            yield order_id, 'Đơn hủy đã nhận tiền', customer, 'Cần hoàn tiền', amount

    return _sheet('Hoàn tiền', [('ID đơn', 'id'), ('Yêu cầu', 'text'), ('Khách hàng', 'text'), ('Trạng thái hoàn', 'text'), ('Số tiền (đ)', 'money')],
                  rows(), 'Hoàn tiền qua yêu cầu đổi trả được ghi nhận mô phỏng')


def _returns(db, options):
    from app.services.commerce.returns import FINISHED, OPEN

    R = m.ReturnRequest
    open_request = R.status.in_(OPEN)
    finished = R.status.in_(tuple(FINISHED.values()))
    filters = {'dang-xu-ly': (open_request,), 'cho-duyet': (R.status == 'Chờ duyệt',), 'hoan-tien': (open_request, R.kind == 'refund'),
               'doi-size': (open_request, R.kind == 'exchange'), 'lich-su': (~open_request,),
               'da-chap-nhan': (or_(R.status.in_(('Đã duyệt', 'Đã nhận hàng trả')), finished),),
               'cho-nhan-hang': (R.status == 'Đã duyệt',), 'kiem-tra': (R.status == 'Đã nhận hàng trả',),
               'cho-hoan-tien': (R.status == 'Đã nhận hàng trả', R.kind == 'refund'), 'hoan-thanh': (finished,), 'tu-choi': (R.status == 'Từ chối',)}
    fields = [('ID yêu cầu', 'id', R.id), ('ID đơn', 'id', R.order_id), ('Khách hàng', 'text', m.User.full_name),
              ('Loại yêu cầu', 'text', case({'refund': 'Hoàn tiền', 'exchange': 'Đổi size'}, value=R.kind, else_=R.kind)),
              ('Trạng thái', 'text', R.status), ('Tiền hoàn (đ)', 'money', R.refund_amount), ('Lý do', 'text', R.reason),
              ('Ghi chú khách hàng', 'text', R.note), ('Ghi chú xử lý', 'text', R.admin_note), ('Ngày gửi', 'datetime', R.created_at)]
    return _query(db, 'Đổi trả và hoàn tiền', fields, select(*(col for _, _, col in fields)).select_from(R).join(m.User, R.user_id == m.User.id)
                  .where(*filters.get(options.tab, ())).order_by(R.id.desc()), 'Hoàn tiền và vận chuyển trả hàng mô phỏng')


def _warranties(db, options):
    statuses = {'active': 'Còn hạn', 'expiring': 'Sắp hết hạn', 'expired': 'Hết hạn', 'none': 'Không bảo hành',
                'unknown': 'Chưa có dữ liệu'}
    records = warranty.warranty_rows(db, product_id=options.product_id)
    if options.tab in statuses:
        records = [row for row in records if row['status'] == options.tab]
    elif options.tab in ('yeu-cau', 'cho-xu-ly'):
        history = warranty.request_history(db, records)
        if options.tab == 'yeu-cau':
            records = [row for row in records if history[row['id']]]
        else:
            records = [row for row in records if any(item['status'] in warranty.OPEN for item in history[row['id']])]
    fields = [('Mã đơn', 'text'), ('Khách hàng', 'text'), ('Email', 'text'), ('Điện thoại', 'text'), ('Mô phỏng', 'center'),
              ('Sản phẩm', 'text'), ('Size', 'text'), ('Màu', 'text'), ('Số lượng đã mua', 'count'),
              ('Ngày mua', 'datetime'), ('Ngày giao', 'datetime'), ('Thời hạn (ngày)', 'count'), ('Bắt đầu bảo hành', 'datetime'),
              ('Hết hạn', 'datetime'), ('Số ngày còn lại', 'count'), ('Trạng thái', 'text')]
    rows = ((f'HYMA{row["order_id"]:05}', row['customer'], row['email'], row['phone'], row['simulated'], row['product_name'],
             row['size'], row['color'], row['purchased_quantity'], _local(row['purchased_at']), _local(row['delivered_at']),
             row['warranty_days'], _local(row['delivered_at']) if row['expires_at'] else None, _local(row['expires_at']),
             row['days_left'], statuses[row['status']]) for row in records)
    return _sheet('Quản lý bảo hành', fields, rows)


def _reviews(db, options):
    R, RR = m.Review, m.ReviewReport
    if options.tab == 'tong-quan':
        total, published, pending, avg = db.execute(select(
            func.count(R.id), func.count(case((R.status == 'published', R.id))), func.count(case((R.status == 'pending', R.id))),
            func.avg(case((R.status == 'published', R.rating))),
        )).one()
        unresolved = db.scalar(select(func.count(RR.id)).where(RR.resolved.is_(False)))
        return _sheet('Tổng quan đánh giá', [('Tổng lượt', 'count'), ('Đã công khai', 'count'), ('Chờ duyệt', 'count'),
                      ('Điểm trung bình (5 sao)', 'weight'), ('Báo cáo chờ xử lý', 'count')], [(total, published, pending, avg, unresolved)])
    reports = select(func.count(RR.id)).where(RR.review_id == R.id, RR.resolved.is_(False)).scalar_subquery()
    filters = {'cho-duyet': R.status == 'pending', 'da-cong-khai': R.status == 'published', 'tu-choi': R.status == 'rejected',
               'bi-bao-cao': reports > 0, 'diem-thap': R.rating <= 2, 'co-anh': func.coalesce(R.image_path, '') != '',
               'that': R.simulated.is_(False), 'mo-phong': R.simulated.is_(True)}
    fields = [('ID', 'id', R.id), ('Sản phẩm', 'text', m.Product.name), ('Người đánh giá', 'text', m.User.full_name),
              ('Sao', 'count', R.rating), ('Bình luận', 'text', R.comment), ('Ảnh', 'text', R.image_path),
              ('Trạng thái', 'text', case({'published': 'Đã công khai', 'pending': 'Chờ duyệt', 'rejected': 'Bị ẩn'}, value=R.status)),
              ('Báo cáo chờ xử lý', 'count', reports), ('Mô phỏng', 'center', R.simulated), ('Ngày gửi', 'datetime', R.created_at)]
    query = (select(*(col for _, _, col in fields)).select_from(R).join(m.Product, R.product_id == m.Product.id)
             .join(m.User, R.user_id == m.User.id))
    if options.tab in filters:
        query = query.where(filters[options.tab])
    return _query(db, 'Đánh giá khách hàng', fields, query.order_by(R.id.desc()))


def _members(db, options):
    tiers = {key for _, key, _ in points.TIERS}
    return _sheet('Thành viên', [('ID khách', 'id'), ('Họ tên', 'text'), ('Email', 'text'), ('Hạng', 'text'),
                                ('Tích lũy từ đơn', 'count'), ('Số dư', 'count'), ('Thay đổi gần nhất', 'datetime'), ('Mô phỏng', 'center')],
                  ((r['id'], r['name'], r['email'], r['tier']['label'], r['earned'], r['balance'], _local(r['last_change_at']), r['simulated'])
                   for r in points.members(db) if (options.tab not in tiers or r['tier']['key'] == options.tab)
                   and (options.tab != 'co-diem' or r['balance'] > 0)))


def _suppliers(db, options):
    return _sheet('Nhà cung cấp', [('ID', 'id'), ('Tên', 'text'), ('Người liên hệ', 'text'), ('Điện thoại', 'text'),
                                  ('Email', 'text'), ('Địa chỉ', 'text'), ('Phiếu nhập', 'count'), ('Số lượng', 'count'),
                                  ('Tiền hàng (đ)', 'money'), ('Nhập gần nhất', 'datetime'), ('Đang hợp tác', 'center'), ('Ghi chú', 'text')],
                  ((r['id'], r['name'], r['contact_name'], r['phone'], r['email'], r['address'], r['receipts'], r['units'],
                    r['cost'], _local(r['last_received_at']), r['active'], r['note']) for r in suppliers.listing(db)
                   if options.tab not in ('dang-hop-tac', 'ngung') or r['active'] == (options.tab == 'dang-hop-tac')))


def _collections(db, options):
    C, I, P = m.Collection, m.CollectionProduct, m.Product
    count = select(func.count(I.id)).where(I.collection_id == C.id).scalar_subquery()
    active_count = select(func.count(I.id)).join(P, I.product_id == P.id).where(I.collection_id == C.id, P.active.is_(True)).scalar_subquery()
    shown = C.active.is_(True) & (active_count > 0)
    filters = {'dang-hien': (shown,), 'dang-tat': (~shown,)}
    return _select(db, 'Bộ sưu tập', [('ID', 'id', C.id), ('Tên', 'text', C.name), ('Đường dẫn', 'text', C.slug),
                   ('Mô tả', 'text', C.description), ('Sản phẩm', 'count', count), ('Đang hiển thị', 'center', shown),
                   ('Thứ tự', 'count', C.position)], C.position, *filters.get(options.tab, ()))


def _promotions(db, options, flash):
    S, I = m.SaleProgram, m.SaleProgramProduct
    at = m.now()
    filters = {'dang-chay': (S.active.is_(True), S.starts_at <= at, S.ends_at > at),
               'sap-chay': (S.active.is_(True), S.starts_at > at), 'da-ket-thuc': (S.active.is_(True), S.ends_at <= at),
               'dang-tat': (S.active.is_(False),)}
    count = select(func.count(I.id)).where(I.program_id == S.id).scalar_subquery()
    return _select(db, 'Flash Sale' if flash else 'Chương trình giảm giá',
                   [('ID', 'id', S.id), ('Tên chương trình', 'text', S.name), ('Mức giảm (%)', 'count', S.percent),
                    ('Bắt đầu', 'datetime', S.starts_at), ('Kết thúc', 'datetime', S.ends_at), ('Áp dụng', 'center', S.active),
                    ('Số sản phẩm', 'count', count), ('Người lập', 'text', S.created_by_name)], S.id,
                   S.kind == ('flash' if flash else 'program'), *filters.get(options.tab, ()))


def _campaigns(db, options, performance=False):
    E = m.EmailCampaign
    filters = {'nhap': (E.status == 'draft',), 'da-gui': (E.status == 'sent',)}
    conditions = filters['da-gui'] if performance or options.panel == 'hieu-qua' else filters.get(options.tab, ())
    return _select(db, 'Hiệu quả marketing' if performance else 'Email marketing',
                   [('ID', 'id', E.id), ('Tên chiến dịch', 'text', E.name), ('Tiêu đề', 'text', E.subject),
                    ('Đối tượng', 'text', E.audience), ('Mã giảm giá', 'text', E.voucher_code),
                    ('Trạng thái', 'text', case({'draft': 'Bản nháp', 'sent': 'Đã gửi'}, value=E.status)),
                    ('Người nhận', 'count', E.recipients), ('Ngày gửi', 'datetime', E.sent_at), ('Mô phỏng', 'center', E.simulated)],
                   E.id, *conditions, subtitle='Việc gửi email được mô phỏng trong đồ án')


def _vouchers(db, options):
    V = m.Voucher
    return _select(db, 'Mã giảm giá', [('Mã', 'text', V.code), ('Mô tả', 'text', V.description),
                   ('Loại', 'text', case({'percent': 'Phần trăm', 'fixed': 'Số tiền', 'shipping': 'Phí giao hàng'}, value=V.kind)),
                   ('Giá trị theo loại', 'count', V.value), ('Đơn tối thiểu (đ)', 'money', V.min_order),
                   ('Giảm tối đa (đ)', 'money', V.max_discount), ('Đã dùng', 'count', V.used_count), ('Giới hạn', 'count', V.usage_limit),
                   ('Hết hạn', 'datetime', V.expires_at), ('Đang bật', 'center', V.active)], V.id)


def _notice_history(db, options):
    rows = []
    for record in reversed(audit.entries(db)):
        if record['area'] != 'notification':
            continue
        data = record.get('after') or {}
        audience = data.get('audience', '')
        rows.append((_local(record['at']), data.get('title'), data.get('body'), data.get('product_id'),
                     'Tất cả khách hàng' if audience == 'all' else SEGMENTS.get(audience, audience),
                     data.get('recipients'), record['by']))
    return _sheet('Thông báo', [('Thời điểm', 'datetime'), ('Tiêu đề', 'text'), ('Nội dung', 'text'), ('ID sản phẩm', 'id'),
                               ('Đối tượng', 'text'), ('Số người nhận', 'count'), ('Người gửi', 'text')], rows)


def _activity(db, options):
    return _sheet('Nhật ký hoạt động', [('ID', 'id'), ('Thời điểm', 'datetime'), ('Khu vực', 'text'),
                                       ('Thao tác', 'text'), ('Người thực hiện', 'text')],
                  ((r['id'], _local(r['at']), r['area'], r['summary'], r['by']) for r in reversed(audit.entries(db))
                   if options.tab in ('', 'tat-ca', r['area'])))


def _roles(db, options):
    # Retain the workbook shape for old links without publishing retired staff data.
    return _sheet('Vai trò và phân quyền', [('ID', 'id'), ('Vai trò', 'text'), ('Quyền', 'text'), ('Số nhân viên', 'count'), ('Ngày tạo', 'datetime')], ())


def _content(db, options):
    content = site_content.read(db)
    groups = {'dai-thong-bao': ('Dải thông báo', content['ticker']),
              'banner': ('Banner', content['slides']), 'footer': ('Footer', content['footer_policies']),
              'menu': ('Menu', content['menu']['links'] + content['menu']['cards'])}
    rows = []
    for key, (label, items) in groups.items():
        if options.panel and options.panel != key:
            continue
        for index, item in enumerate(items, 1):
            item = {'text': item} if isinstance(item, str) else item
            details = '\n'.join(f'{name} · {value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)}'
                                for name, value in item.items() if value)
            rows.append((label, index, item.get('title') or item.get('label') or item.get('text'), details))
    return _sheet(groups.get(options.panel, ('Nội dung website',))[0],
                  [('Phần', 'text'), ('Thứ tự', 'count'), ('Nội dung', 'text'), ('Chi tiết', 'text')], rows)


def _articles(db, options):
    A = m.Article
    if options.panel == 'chuyen-muc':
        return _query(db, 'Danh mục bài viết', [('Danh mục', 'text'), ('Số bài', 'count')],
                      select(A.category, func.count(A.id)).group_by(A.category).order_by(A.category))
    filters = {'da-dang': (A.status == 'published',), 'nhap': (A.status == 'draft',)}
    return _select(db, 'Bài viết', [('ID', 'id', A.id), ('Tiêu đề', 'text', A.title), ('Danh mục', 'text', A.category),
                   ('Đường dẫn', 'text', A.slug), ('Giới thiệu', 'text', A.intro), ('Ảnh', 'text', A.image), ('Phút đọc', 'count', A.minutes),
                   ('Trạng thái', 'text', case({'published': 'Đã đăng', 'draft': 'Bản nháp'}, value=A.status)),
                   ('Người tạo', 'text', A.created_by_name), ('Ngày cập nhật', 'datetime', A.updated_at)],
                   A.id, *filters.get(options.tab, ()), *((A.category == options.category,) if options.category else ()))


def _static_pages(db, options):
    return _sheet('Trang tĩnh', [('Tiêu đề', 'text'), ('Đường dẫn', 'text'), ('Trạng thái', 'text'), ('Giới thiệu', 'text'),
                                 ('Nội dung', 'text'), ('Người cập nhật', 'text'), ('Ngày cập nhật', 'datetime')],
                  ((r['title'], r['href'], r['status'], r['intro'], '\n'.join(f'{heading}\n{body}' for heading, body in r['sections']),
                    r['updated_by_name'], _local(r['updated_at'])) for r in pages.admin_list(db)))


def _media(db, options):
    folders = {'san-pham': '', 'danh-gia': 'reviews', 'anh-dai-dien': 'avatars', 'doi-tra': 'returns'}
    return _sheet('Thư viện media', [('Đường dẫn ảnh', 'text'), ('Nhóm', 'text'), ('Dung lượng (byte)', 'count'),
                                    ('Cập nhật', 'datetime'), ('Nơi sử dụng', 'text')],
                  ((r['path'], r['folder_label'], r['size'], _local(r['modified']), ', '.join(r['uses'])) for r in media.library(db)
                   if (options.tab not in folders or r['folder'] == folders[options.tab]) and (options.tab != 'chua-dung' or not r['uses'])))


def _settings(db, options):
    from app.core.config import settings
    from app.services.commerce.orders import FREE_SHIPPING_FROM, ZONES
    from app.core.integrations import describe

    store = store_settings.read(db, store_settings.STORE_KEY, store_settings.STORE_DEFAULT)
    seo = store_settings.read(db, store_settings.SEO_KEY, store_settings.SEO_DEFAULT)
    sections = {
        'cua-hang': ('Cửa hàng', [('Email cửa hàng', store['email']),
                                 *((s['city'], f"{s['address']} · {s['phone']}") for s in store['stores'])]),
        'giao-dien': ('Giao diện', [('Giao diện đang dùng', settings.frontend)]),
        'giao-hang': ('Vận chuyển', [('Số vùng giao hàng', len(ZONES)), ('Miễn phí giao từ (đ)', FREE_SHIPPING_FROM)]),
        'thanh-toan': ('Thanh toán', [('Hạn thanh toán (phút)', settings.payment_timeout_minutes),
                                    ('VietQR đã cấu hình', bool(settings.vietqr_bank and settings.vietqr_account_no)),
                                    ('payOS đã cấu hình', bool(settings.payos_client_id and settings.payos_api_key and settings.payos_checksum_key))]),
        'thong-bao': ('Thông báo tự động', list(store_settings.notice_settings(db).items())),
        'seo': ('SEO', [('Tiêu đề', seo['title']), ('Mô tả', seo['description'])]),
        'bao-mat': ('Bảo mật', [('Cookie bảo mật', settings.cookie_secure), ('Cookie SameSite', settings.cookie_samesite),
                              ('Hạn phiên (ngày)', settings.session_days), ('Giới hạn tải lên (MB)', settings.max_upload_mb)]),
        'tich-hop': ('Tích hợp', [(r['name'], bool(r['configured'])) for r in describe(db.bind.dialect.name)]),
    }
    return _sheet('Cài đặt', [('Phần', 'text'), ('Mục', 'text'), ('Giá trị', 'text')],
                  ((label, name, value) for key, (label, rows) in sections.items() if not options.panel or options.panel == key
                   for name, value in rows), 'Trạng thái cấu hình của cửa hàng')


def _reconciliation(db, options):
    from app.services.commerce.reconciliation import reconcile

    report = reconcile(db, *options.bounds())
    tab = options.tab
    if tab in ('can-xu-ly', 'chung-tu', 'hoan-tien'):
        key, label, title, fmt = {'can-xu-ly': ('issues', 'reason', 'Vấn đề', 'text'),
                                  'chung-tu': ('payments', 'reference', 'Chứng từ', 'text'),
                                  'hoan-tien': ('refunds', 'amount', 'Số tiền hoàn (đ)', 'money')}[tab]
        fields = [('ID đơn', 'id'), ('Khách hàng', 'text'), ('Phương thức', 'text'), ('Tổng tiền (đ)', 'money'),
                  ('Trạng thái đơn', 'text'), (title, fmt), ('Ngày ghi nhận', 'datetime'), ('Mô phỏng', 'center')]
        return _sheet('Đối soát', fields, ((r['order_id'], r['customer'], r['method'], r['total'], r['status'], r[label], _local(r.get('at')),
                                           r['simulated'] or key == 'refunds') for r in report[key]), 'Thanh toán mô phỏng trong đồ án')
    fields = [('Phương thức', 'text'), ('Số đơn', 'count'), ('Phải thu (đ)', 'money'), ('Đã ghi nhận (đ)', 'money'),
              ('Chưa ghi nhận (đ)', 'money'), ('Đơn hủy', 'count'), ('Hoàn tiền (đ)', 'money')]
    return _sheet('Đối soát', fields, ((r['label'], r['orders'], r['expected'], r['confirmed'], r['open'], r['cancelled'], r['refunded'])
                                      for r in report['methods']), 'Thanh toán mô phỏng trong đồ án')


def _statistics(db, options):
    since, until = options.bounds()
    start, end = (since + OFFSET).date(), (until + OFFSET).date() - timedelta(days=1)
    if options.panel == 'don-hang':
        O = m.Order
        counts = dict(db.execute(select(O.status, func.count(O.id)).where(O.created_at >= since, O.created_at < until)
                                 .group_by(O.status)).all())
        value = db.scalar(select(func.avg(O.total_amount)).where(O.created_at >= since, O.created_at < until, O.status != 'Đã hủy'))
        return _sheet('Thống kê đơn hàng', [('Trạng thái', 'text'), ('Số đơn', 'count'), ('Giá trị đơn trung bình', 'money')],
                      [*((order_status_label(status), counts.get(status, 0), None) for status in ORDER_TRANSITIONS),
                       ('Tất cả đơn', sum(counts.values()), round(value) if value is not None else None)])
    if options.panel == 'khach-hang':
        U = m.User
        totals = order_totals(db)
        buyers = Counter()
        joined = Counter()
        for uid, created, simulated in db.execute(select(U.id, U.created_at, U.simulated).where(U.role == 'user')):
            kept, spent, _ = totals.get(uid, (0, 0, None))
            buyers.update({'Tổng số khách hàng': 1, 'Khách mô phỏng': int(simulated), 'Khách đã mua': int(kept > 0), 'Khách mua lại': int(kept > 1),
                           'Tổng chi tiêu (đ)': spent})
            if since <= created < until:
                joined[(created + OFFSET).date()] += 1
        return _sheet('Thống kê khách hàng', [('Chỉ số', 'text'), ('Số lượng', 'count'), ('Ngày', 'date')],
                      [*((name, value, None) for name, value in buyers.items()),
                       *(('Khách đăng ký mới', count, day) for day, count in sorted(joined.items()))])
    if options.panel == 'marketing':
        from app.services.content.campaigns import serialize
        E = m.EmailCampaign
        sent = db.scalars(select(E).where(E.status == 'sent', E.sent_at >= since, E.sent_at < until).order_by(E.sent_at.desc())).all()
        def campaign_rows():
            for row in sent:
                result = serialize(db, row).get('results') or {}
                yield row.name, row.sent_at + OFFSET, row.recipients, result.get('orders'), result.get('revenue')

        return _sheet('Hiệu quả marketing', [('Chiến dịch', 'text'), ('Ngày gửi', 'datetime'), ('Người nhận', 'count'),
                                              ('Đơn dùng mã', 'count'), ('Doanh thu', 'money')],
                      campaign_rows(), 'Tính theo ngày gửi. Kết quả sử dụng mã tính từ lúc gửi. Gửi email mô phỏng.')
    data = analytics.sales_stats(db, start, end, options.low, limit=100)
    subtitle = f'{start:%d/%m/%Y} đến {end:%d/%m/%Y} | ' + ('Có đơn mô phỏng' if data['simulated'] else 'Giờ Việt Nam (UTC+7)')
    if options.panel == 'sap-het':
        fields = [('Sản phẩm', 'text'), ('Danh mục', 'text'), ('Tồn còn', 'count'), ('Đã bán', 'count'), ('Bán/ngày', 'weight'), ('Còn đủ bán (ngày)', 'weight')]
        keys = ('name', 'category', 'stock', 'sold', 'per_day', 'days_left')
        return _sheet('Thống kê tồn kho', fields, (tuple(r[k] for k in keys) for r in data['running_low']), subtitle)
    if options.panel == 'ban-chay' and options.tab == 'slow':
        # Plan 2026-12-09-slow-sellers: designs on sale with stock left, fewest sold in the period first (none sold included).
        fields = [('Sản phẩm', 'text'), ('Danh mục', 'text'), ('Tồn còn', 'count'), ('Đã bán', 'count'), ('Bán gần nhất', 'datetime'),
                  ('Lên kệ', 'date'), ('Vốn tồn (đ)', 'money')]
        rows = ((r['name'], r['category'], r['stock'], r['quantity'], datetime.fromisoformat(r['last_sold']) + OFFSET if r['last_sold'] else None,
                 date.fromisoformat(r['listed']), r['stock_value']) for r in data['slow_sellers'])
        return _sheet('Sản phẩm bán chậm', fields, rows, f'{subtitle} | {data["unsold_count"]} mẫu còn hàng chưa bán được chiếc nào')
    if options.panel in ('ban-chay', 'loi-nhuan'):
        fields = [('Sản phẩm', 'text'), ('Danh mục', 'text'), ('Đã bán', 'count'), ('Doanh thu (đ)', 'money'), ('Giá vốn (đ)', 'money'),
                  ('Lãi gộp (đ)', 'money'), ('Tồn còn', 'count')]
        keys = ('name', 'category', 'quantity', 'revenue', 'cost', 'profit', 'stock')
        name = 'Giá vốn và lãi gộp' if options.panel == 'loi-nhuan' else 'Thống kê sản phẩm'
        return _sheet(name, fields, (tuple(r[k] for k in keys) for r in data['best_sellers']), subtitle)
    if options.panel == 'danh-muc':
        quantities, revenues = Counter(), Counter()
        for product in data['best_sellers']:
            quantities[product['category']] += product['quantity']
            revenues[product['category']] += product['revenue']
        if data['products_sold'] > len(data['best_sellers']):
            subtitle += ' | 100 thiết kế bán nhiều nhất'
        return _sheet('Thống kê danh mục', [('Danh mục', 'text'), ('Đã bán', 'count'), ('Doanh thu gộp', 'money')],
                      ((name, quantities[name], revenue) for name, revenue in revenues.most_common()), subtitle)
    if options.panel == 'tuy-chinh':
        metrics = {'revenue': 'Tổng giá trị đơn', 'goods_revenue': 'Doanh thu gộp', 'discount_total': 'Giảm giá',
                   'cost_estimate': 'Giá vốn ước tính', 'gross_profit': 'Lãi gộp ước tính', 'orders': 'Đơn chưa hủy',
                   'cancelled': 'Đơn hủy', 'units': 'Sản phẩm đã bán'}
        selected = options.q.split(',')
        units = {'orders': 'đơn', 'cancelled': 'đơn', 'units': 'sản phẩm'}
        return _sheet('Báo cáo tùy chỉnh', [('Chỉ số', 'text'), ('Giá trị', 'count'), ('Đơn vị', 'text')],
                      ((metrics[key], data[key], units.get(key, 'đ')) for key in dict.fromkeys(selected) if key in metrics), subtitle)
    O, R = m.Order, m.ReturnRequest
    refunds = (select(R.order_id, func.sum(R.refund_amount).label('total')).where(R.status == 'Đã hoàn tiền')
               .group_by(R.order_id).subquery())
    daily = defaultdict(lambda: [0, 0, 0])
    for created, total, shipping, refunded in db.execute(
        select(O.created_at, O.total_amount, O.shipping_fee, refunds.c.total)
        .outerjoin(refunds, O.id == refunds.c.order_id).where(O.status != 'Đã hủy', O.created_at >= since, O.created_at < until)
    ):
        row = daily[(created + OFFSET).date()]
        row[0] += total - (shipping or 0) - (refunded or 0)
        row[1] += refunded or 0
        row[2] += 1
    return _sheet('Thống kê doanh thu', [('Ngày', 'date'), ('Doanh thu thuần (đ)', 'money'), ('Hoàn tiền mô phỏng (đ)', 'money'), ('Số đơn', 'count')],
                  ((day, *values) for day, values in sorted(daily.items())), subtitle)


def _model_runs(db, options):
    R = m.ModelRun
    return _select(db, 'Nhật ký xử lý AI', [('ID', 'id', R.id), ('Tác vụ', 'text', R.kind), ('Trạng thái', 'text', R.status),
                   ('Kết quả', 'text', R.message), ('Bắt đầu', 'datetime', R.created_at), ('Hoàn tất', 'datetime', R.finished_at)],
                   R.id.desc())


def _ai_status(db, options):
    from app.ai.content_recommender import embedding_health
    from app.ai.hybrid_recommender import get_alpha
    from app.ai.model_config import get_config
    from app.core.config import settings
    from app.repositories.catalog import active_products
    from app.services.recommendation.methodology import cf_stats

    panel = options.panel
    if panel == 'lich-su':
        return _model_runs(db, options)
    products = active_products(db) if panel != 'cau-hinh' else []
    rows = []
    if panel in ('', 'trang-thai', 'ai-clip'):
        clip = embedding_health(db, products)
        rows.extend([('CLIP', 'Mô hình', settings.clip_model), ('CLIP', 'Thiết bị', settings.clip_device),
                     ('CLIP', 'Embedding hợp lệ', clip['valid']), ('CLIP', 'Embedding đã cũ', clip['stale']),
                     ('CLIP', 'Chưa tạo embedding', clip['missing'])])
    if panel in ('', 'trang-thai', 'ai-cf'):
        cf = cf_stats(db, products)
        rows.extend([('Lọc cộng tác', 'Mô hình', cf['engine']), ('Lọc cộng tác', 'Tương tác', cf['interactions']),
                     ('Lọc cộng tác', 'Người dùng có tương tác', cf['users']), ('Lọc cộng tác', 'Sản phẩm có tương tác', cf['items'])])
    if panel in ('', 'cau-hinh'):
        config = get_config(db)
        rows.extend([('Cấu hình', 'Trọng số CF (α)', get_alpha(db)), ('Cấu hình', 'Mô hình hành vi', config['engine']),
                     ('Cấu hình', 'Trọng số ảnh CLIP', config['image_weight']), ('Cấu hình', 'Hệ số giảm theo độ gần đây', config['gamma']),
                     ('Cấu hình', 'Trọng số Markov', config['markov_weight']), ('Cấu hình', 'Trọng số TF-IDF', config['text_weight'])])
    return _sheet('Mô hình gợi ý', [('Phần', 'text'), ('Chỉ số', 'text'), ('Giá trị', 'text')], rows)


def _interactions(db, options):
    if options.panel != 'bieu-do':
        return _raw(db, 'interactions')
    I = m.Interaction
    stages = list(analytics.STAGE_LABELS)
    stage = options.tab
    query = select(I.interaction_type, I.created_at, I.simulated).where(I.created_at >= m.now() - timedelta(days=options.days))
    if stage in stages:
        query = query.where(I.interaction_type == stage)
    daily = defaultdict(Counter)
    for kind, created, simulated in db.execute(shopper_only(query)):
        day = (created + OFFSET).date()
        daily[day][kind] += 1
        daily[day]['simulated'] += int(simulated)
    labels = [stage] if stage in stages else stages
    fields = [('Ngày', 'date'), *((analytics.STAGE_LABELS[k], 'count') for k in labels), ('Mô phỏng', 'count')]
    return _sheet('Biểu đồ tương tác', fields, ((day, *(counts[k] for k in labels), counts['simulated'])
                                               for day, counts in sorted(daily.items())))


def _methodology(db, options):
    from app.services.recommendation.methodology import describe

    data = describe(db)
    sections = {'du-lieu': ('dataset', 'simulation'), 'clip': ('clip',), 'cf': ('cf',), 'hybrid': ('hybrid',),
                'xep-hang': ('candidates', 'updates'), 'danh-gia': ('evaluation',), 'ab': ('ab',)}
    if options.panel == 'tong-quan':
        rows = ((stage['title'], stage['status'], stage['detail']) for stage in data['stages'])
    elif options.panel == 'ly-do':
        rows = [
            *(('Mã lý do', code, f"{info['label']} · {info['rule']} · {info['where']}") for code, info in data['reasons'].items()),
            *(('Hạn chế', 'Phương pháp', note) for note in data['limitations']),
        ]
    else:
        selected = sections.get(options.panel)
        rows = ((section['title'], name, value) for section in data['sections'] if selected is None or section['id'] in selected
                for name, value in section['rows'])
    return _sheet('Phương pháp và bằng chứng', [('Mục', 'text'), ('Nội dung', 'text'), ('Chi tiết', 'text')],
                  rows)


def _dataset(db, options):
    from app.services.recommendation.methodology import DATASET_SOURCE, catalog_quality
    from app.repositories.catalog import active_products

    products = active_products(db)
    missing = catalog_quality(db, products)['missing']
    return _sheet('Chất lượng dữ liệu', [('Chỉ số', 'text'), ('Giá trị', 'text')], [
        ('Nguồn dữ liệu', DATASET_SOURCE), ('Sản phẩm đang bán', len(products)), ('Thiếu ảnh', missing['image']),
        ('Thiếu mô tả', missing['description']), ('Hết hàng', missing['variants_in_stock']),
        ('Tương tác mô phỏng', db.scalar(shopper_only(select(func.count()).select_from(m.Interaction).where(m.Interaction.simulated.is_(True))))),
        ('Người dùng mô phỏng', db.scalar(select(func.count()).select_from(m.User).where(m.User.simulated.is_(True), m.User.role != 'admin'))),
    ])


def _online(db, options):
    from app.services.recommendation.experiments import get_experiment, online_metrics

    config = get_experiment(db)
    fields = [('Nhóm hoặc vị trí', 'text'), ('Mô hình', 'text'), ('Hiển thị', 'count'), ('Nhấp', 'count'), ('CTR', 'rate'),
              ('Chuyển đổi', 'count'), ('Tỉ lệ chuyển đổi', 'rate'), ('Mua hàng', 'count')]
    if options.panel == 'cau-hinh':
        return _sheet('Cấu hình thử nghiệm AB', [('Mục', 'text'), ('Giá trị', 'text')],
                      ((title, config[key]) for key, title in [('name', 'Tên thử nghiệm'), ('enabled', 'Đang bật'), ('a', 'Mô hình A'), ('b', 'Mô hình B')]))
    if options.panel != 'vi-tri' and not config['started_at']:
        return _sheet('Thử nghiệm AB', fields, (), 'Chưa có lần chạy thử nghiệm A/B')
    data = online_metrics(db, options.days)
    arms = data['arms'] or {}
    rows = data['slots'] if options.panel == 'vi-tri' else [{**arms[group], 'slot': f'Nhóm {group}'} for group in ('A', 'B') if group in arms]
    keys = ('slot', 'method', 'impressions', 'clicks', 'ctr', 'conversions', 'conversion_rate', 'purchases')
    subtitle = f'{options.days} ngày gần nhất' + (' | Có sự kiện mô phỏng' if data['simulated'] else '')
    return _sheet('Thử nghiệm AB', fields, (tuple(r[k] for k in keys) for r in rows), subtitle)


def _raw(db, kind):
    header, rows = analytics.EXPORTS[kind]
    formats = analytics.SHEET_FORMATS[kind]
    if kind == 'rec_events':
        E = m.RecEvent
        header = [*header, 'Mô phỏng']
        formats += ('center',)
        rows = lambda db: db.execute(select(E.id, E.user_id, E.visitor, E.slot, E.method, E.product_id, E.event,
                                           E.position, E.experiment_group, E.created_at, E.simulated).order_by(E.id).execution_options(yield_per=2000))
    return Sheet(analytics.SHEET_NAMES[kind], header, _local_rows(row for row in rows(db)), formats, analytics.SHEET_SUBTITLES[kind])


# Insertion order is the workbook order. Match each sheet to the permissions of its source page.
REPORTS = {
    'orders': (('ban-hang', 'phan-tich'), _orders),
    'products': (('san-pham', 'phan-tich'), _products),
    'interactions': (('khach-hang', 'ai', 'phan-tich'), _interactions),
    'evaluations': (('ai', 'phan-tich'), lambda db, o: _raw(db, 'evaluations')),
    'rec_events': (('ai', 'phan-tich'), lambda db, o: _raw(db, 'rec_events')),
    'categories': (('san-pham',), _taxonomy),
    'brands': (('san-pham',), lambda db, o: _taxonomy(db, o, brands=True)),
    'variants': (('san-pham',), _variants),
    'collections': (('san-pham',), _collections),
    'stock': (('san-pham',), lambda db, o: _variants(db, o, stock=True)),
    'receipts': (('san-pham',), lambda db, o: _slips(db, o, 'receipts')),
    'issues': (('san-pham',), lambda db, o: _slips(db, o, 'issues')),
    'stocktakes': (('san-pham',), lambda db, o: _slips(db, o, 'stocktakes')),
    'stock_movements': (('san-pham',), _movements),
    'suppliers': (('san-pham',), _suppliers),
    'returns': (('ban-hang',), _returns),
    'warranties': (('ban-hang',), _warranties),
    'transactions': (('ban-hang',), lambda db, o: _orders(db, o, transactions=True)),
    'reconciliation': (('ban-hang', 'phan-tich'), _reconciliation),
    'users': (('khach-hang', 'he-thong'), _accounts),
    'segments': (('khach-hang',), lambda db, o: _accounts(db, o, segmented=True)),
    'members': (('khach-hang',), _members),
    'reviews': (('khach-hang',), _reviews),
    'vouchers': (('marketing', 'phan-tich'), _vouchers),
    'flash_sales': (('marketing',), lambda db, o: _promotions(db, o, flash=True)),
    'sale_programs': (('marketing',), lambda db, o: _promotions(db, o, flash=False)),
    'email_campaigns': (('marketing',), _campaigns),
    'campaign_performance': (('marketing', 'phan-tich'), lambda db, o: _campaigns(db, o, performance=True)),
    'notifications': (('marketing',), _notice_history),
    'model_runs': (('ai',), _model_runs),
    'ai_status': (('ai',), _ai_status),
    'methodology': (('ai',), _methodology),
    'online': (('ai',), _online),
    'dataset': (('ai',), _dataset),
    'site_content': (('noi-dung',), _content),
    'articles': (('noi-dung',), _articles),
    'pages': (('noi-dung',), _static_pages),
    'media': (('noi-dung',), _media),
    'statistics': (('phan-tich',), _statistics),
    'roles': (('he-thong',), _roles),
    'audit': (('he-thong',), _activity),
    'settings': (('he-thong',), _settings),
}


def _recommendation_report(db, days, include_online):
    sales = analytics.shop_analytics(db, days)
    rows = [('Doanh thu từ đề xuất', sales['recommendation_revenue'], 'đ')]
    if include_online:
        from app.services.recommendation.experiments import online_metrics
        slots = online_metrics(db, days)['slots']
        impressions = sum(row['impressions'] for row in slots)
        clicks = sum(row['clicks'] for row in slots)
        rows.extend([('Lượt hiển thị', impressions, 'lượt'), ('Lượt nhấp', clicks, 'lượt'),
                     ('CTR', round(100 * clicks / impressions, 2) if impressions else None, '%')])
    return _sheet('Hiệu quả đề xuất AI', [('Chỉ số', 'text'), ('Giá trị', 'weight'), ('Đơn vị', 'text')],
                  rows, f'{days} ngày gần nhất tính đến hiện tại')


def report_xlsx(db, kind, options, permissions):
    if kind == 'statistics' and options.panel == 'goi-y-ai':
        return workbook([_recommendation_report(db, options.days, 'ai' in permissions)])
    if kind:
        return workbook([REPORTS[kind][1](db, options)])

    # Summary rows are already in local time. Keep this period separate from the unfiltered detail sheets.
    sheets = analytics.analytics_sheets(db, options.days)
    defaults = ReportOptions(days=options.days)
    for key, (required, build) in REPORTS.items():
        if key != 'roles' and permissions.intersection(required):
            selected = replace(defaults, tab='all') if key == 'products' else defaults
            sheets.append(build(db, selected))
    return workbook(sheets)
