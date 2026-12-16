"""What the admin routes of group "Marketing" do (app/routes/admin/marketing.py): reads, writes and checks behind each endpoint."""
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from app.models import Product, now
from app.schemas import CampaignIn, NoticeIn, SaleProgramIn, VoucherIn
from app.services.accounts import audit
from app.services.admin import ops as admin_ops


def vouchers(db):
    from app.models import Voucher
    return [serialize_voucher(v) for v in db.scalars(select(Voucher).order_by(Voucher.id))]

def serialize_voucher(v):
    from datetime import timedelta
    from app.core.local_time import local_date
    # expires_at is the first moment the code no longer works (the start of the next Việt Nam day); expires_on is the last
    # day it works, as the admin form shows it.
    return {'id': v.id, 'code': v.code, 'description': v.description, 'kind': v.kind, 'value': v.value, 'min_order': v.min_order,
            'max_discount': v.max_discount, 'usage_limit': v.usage_limit, 'used_count': v.used_count, 'active': v.active,
            'expires_at': v.expires_at.isoformat() if v.expires_at else None,
            'expires_on': local_date(v.expires_at - timedelta(seconds=1)).isoformat() if v.expires_at else None}

def voucher_values(payload: VoucherIn) -> dict:
    """The columns of a voucher from the form: the code in capitals, the last valid day turned into the moment it ends."""
    from datetime import timedelta
    from app.core.local_time import day_start_utc
    values = payload.model_dump(exclude={'expires_on'})
    values['code'] = payload.code.upper()
    values['expires_at'] = day_start_utc(payload.expires_on + timedelta(days=1)) if payload.expires_on else None
    return values

def create_voucher(payload: VoucherIn, db):
    from app.models import Voucher
    voucher = Voucher(**voucher_values(payload))
    db.add(voucher)
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Mã này đã tồn tại.')
    return serialize_voucher(voucher)

def edit_voucher(voucher_id: int, payload: VoucherIn, db):
    from app.models import Voucher
    voucher = db.get(Voucher, voucher_id)
    if not voucher: raise HTTPException(404, 'Không tìm thấy mã giảm giá.')
    for key, value in voucher_values(payload).items(): setattr(voucher, key, value)
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, 'Mã này đã tồn tại.')
    return serialize_voucher(voucher)

def remove_voucher(voucher_id: int, db, user):
    from app.models import Voucher
    voucher = db.get(Voucher, voucher_id)
    if not voucher: raise HTTPException(404, 'Không tìm thấy mã giảm giá.')
    code = voucher.code
    admin_ops.delete_voucher(db, voucher)
    audit.record(db, user, 'voucher', f'Xóa mã giảm giá {code}')
    db.commit()
    return {'ok': True}

# ---- Admin backlog, round M (plan 2026-12-05-admin-backlog-m) ----
NOTICE_LIMIT = 2000  # most accounts one notice may reach

def send_notice(payload: NoticeIn, db, user):
    from app.models import Notification
    from app.services.admin.segments import SEGMENTS, audience
    if payload.product_id is not None and not db.get(Product, payload.product_id): raise HTTPException(404, 'Không tìm thấy sản phẩm để gắn vào thông báo.')
    ids = audience(db, payload.audience)
    if not ids: raise HTTPException(409, 'Nhóm này chưa có khách nào.')
    if len(ids) > NOTICE_LIMIT: raise HTTPException(409, f'Mỗi lần chỉ gửi tối đa {NOTICE_LIMIT:,} tài khoản.'.replace(',', '.'))
    db.add_all([Notification(user_id=uid, kind='promo', title=payload.title, body=payload.body, product_id=payload.product_id) for uid in ids])
    group = 'mọi khách' if payload.audience == 'all' else f'nhóm {SEGMENTS[payload.audience]}'
    audit.record(db, user, 'notification', f'Gửi thông báo “{payload.title}” tới {len(ids):,} tài khoản ({group})'.replace(',', '.'),
                 after={**payload.model_dump(), 'recipients': len(ids)})
    db.commit()
    return {'recipients': len(ids)}

# Sale programs and e-mail campaigns (plan 2026-12-05-admin-l3-sales-campaigns, #12 and #14); the audit area is `sale`.
def program_or_404(db, program_id):
    from app.models import SaleProgram
    program = db.get(SaleProgram, program_id)
    if not program: raise HTTPException(404, 'Không tìm thấy chương trình giảm giá.')
    return program

def program_summary(program):
    return {'kind': program.kind, 'percent': program.percent, 'active': program.active, 'starts_at': program.starts_at.isoformat(),
            'ends_at': program.ends_at.isoformat(), 'products': len(program.items)}

def sale_programs(db):
    from app.models import SaleProgram
    from app.services.commerce.pricing import serialize_program
    return [serialize_program(db, p) for p in db.scalars(select(SaleProgram).order_by(SaleProgram.starts_at.desc(), SaleProgram.id.desc()))]

def create_sale_program(payload: SaleProgramIn, db, user):
    from app.models import SaleProgram
    from app.services.commerce.pricing import KINDS, apply_program, serialize_program
    program = SaleProgram(created_by_name=user.full_name)
    apply_program(db, program, payload)
    db.add(program); db.flush()
    audit.record(db, user, 'sale', f'Tạo {KINDS[program.kind].lower()} “{program.name}” (−{program.percent}%)', None, program_summary(program))
    db.commit()
    return serialize_program(db, program)

def edit_sale_program(program_id: int, payload: SaleProgramIn, db, user):
    from app.services.commerce.pricing import apply_program, serialize_program
    program = program_or_404(db, program_id)
    before = program_summary(program)
    apply_program(db, program, payload)
    db.flush()
    after = program_summary(program)
    audit.record(db, user, 'sale', f'Sửa chương trình “{program.name}”' + ('' if program.active else ' (đang tắt)'), before, after)
    db.commit()
    return serialize_program(db, program)

def delete_sale_program(program_id: int, db, user):
    from app.services.commerce.pricing import forget
    program = program_or_404(db, program_id)
    if program.starts_at <= now(): raise HTTPException(409, 'Chương trình đã bắt đầu nên không xóa được, chỉ tắt được.')
    audit.record(db, user, 'sale', f'Xóa chương trình “{program.name}”', program_summary(program), None)
    db.delete(program); forget(db); db.commit()
    return {'ok': True}

def campaign_or_404(db, campaign_id, draft=False):
    from app.models import EmailCampaign
    campaign = db.get(EmailCampaign, campaign_id)
    if not campaign: raise HTTPException(404, 'Không tìm thấy chiến dịch.')
    if draft and campaign.status != 'draft': raise HTTPException(409, 'Chiến dịch đã gửi, không sửa hay xóa được nữa.')
    return campaign

def campaigns(db):
    from app.models import EmailCampaign
    from app.services.content.campaigns import serialize
    return [serialize(db, c) for c in db.scalars(select(EmailCampaign).order_by(EmailCampaign.created_at.desc(), EmailCampaign.id.desc()))]

def create_campaign(payload: CampaignIn, db, user):
    from app.models import EmailCampaign
    from app.services.content.campaigns import check_voucher, serialize
    check_voucher(db, payload.voucher_code)
    campaign = EmailCampaign(**payload.model_dump(), status='draft', simulated=True, created_by_name=user.full_name)
    db.add(campaign); db.flush()
    audit.record(db, user, 'sale', f'Soạn chiến dịch “{campaign.name}” (nháp)', None, {'audience': campaign.audience, 'voucher_code': campaign.voucher_code})
    db.commit()
    return serialize(db, campaign)

def edit_campaign(campaign_id: int, payload: CampaignIn, db, user):
    from app.services.content.campaigns import check_voucher, serialize
    campaign = campaign_or_404(db, campaign_id, draft=True)
    check_voucher(db, payload.voucher_code)
    for key, value in payload.model_dump().items(): setattr(campaign, key, value)
    db.commit()
    return serialize(db, campaign)

def delete_campaign(campaign_id: int, db, user):
    campaign = campaign_or_404(db, campaign_id, draft=True)
    audit.record(db, user, 'sale', f'Xóa chiến dịch nháp “{campaign.name}”', {'audience': campaign.audience}, None)
    db.delete(campaign); db.commit()
    return {'ok': True}

def send_campaign(campaign_id: int, db, user):
    from app.services.content.campaigns import recipients, serialize
    campaign = campaign_or_404(db, campaign_id)
    if campaign.status == 'sent': raise HTTPException(409, 'Chiến dịch này đã gửi rồi.')
    found = recipients(db, campaign.audience)
    if not found: raise HTTPException(409, 'Nhóm người nhận đang trống, chưa gửi được.')
    campaign.status, campaign.recipients, campaign.sent_at = 'sent', len(found), now()
    audit.record(db, user, 'sale', f'Gửi chiến dịch “{campaign.name}” tới {len(found)} người (mô phỏng, không gửi email thật)', None,
                 {'recipients': len(found), 'simulated': True})
    db.commit()
    return serialize(db, campaign)
