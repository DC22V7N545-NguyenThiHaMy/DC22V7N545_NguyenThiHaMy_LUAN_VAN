"""Admin API, group "Marketing" (/api/admin, admin session required; each route declares its permission group)."""
from fastapi import APIRouter, Depends
from app.core.database import get_db
from app.schemas import CampaignIn, NoticeIn, SaleProgramIn, VoucherIn
from app.services.accounts.auth import admin_user
from app.services.accounts.permissions import allow
from app.services.admin import marketing as marketing_service
from app.services.admin.marketing import campaign_or_404

router = APIRouter(prefix='/api/admin', dependencies=[Depends(admin_user)])

@router.get('/vouchers', dependencies=allow('marketing', 'phan-tich'))
def vouchers(db=Depends(get_db)):
    return marketing_service.vouchers(db=db)

@router.post('/vouchers', dependencies=allow('marketing'), status_code=201)
def create_voucher(payload: VoucherIn, db=Depends(get_db)):
    return marketing_service.create_voucher(payload=payload, db=db)

@router.put('/vouchers/{voucher_id}', dependencies=allow('marketing'))
def edit_voucher(voucher_id: int, payload: VoucherIn, db=Depends(get_db)):
    return marketing_service.edit_voucher(voucher_id=voucher_id, payload=payload, db=db)

@router.delete('/vouchers/{voucher_id}', dependencies=allow('marketing'))
def remove_voucher(voucher_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Orders keep the code they used as text, so the voucher itself can go."""
    return marketing_service.remove_voucher(voucher_id=voucher_id, db=db, user=user)

@router.post('/notifications', dependencies=allow('marketing'), status_code=201)
def send_notice(payload: NoticeIn, db=Depends(get_db), user=Depends(admin_user)):
    """#13: an in-app notice to every shopper or to one group. Never an email (the shop sends no real mail campaigns)."""
    return marketing_service.send_notice(payload=payload, db=db, user=user)

@router.get('/sale-programs', dependencies=allow('marketing'))
def sale_programs(db=Depends(get_db)):
    """Every program, the latest start first."""
    return marketing_service.sale_programs(db=db)

@router.post('/sale-programs', dependencies=allow('marketing'), status_code=201)
def create_sale_program(payload: SaleProgramIn, db=Depends(get_db), user=Depends(admin_user)):
    return marketing_service.create_sale_program(payload=payload, db=db, user=user)

@router.put('/sale-programs/{program_id}', dependencies=allow('marketing'))
def edit_sale_program(program_id: int, payload: SaleProgramIn, db=Depends(get_db), user=Depends(admin_user)):
    """Any program can be edited or switched off; orders already placed keep the price they were placed at."""
    return marketing_service.edit_sale_program(program_id=program_id, payload=payload, db=db, user=user)

@router.delete('/sale-programs/{program_id}', dependencies=allow('marketing'))
def delete_sale_program(program_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Only a program that has not started yet goes; one that has started may have sold at its price, so it is switched off instead."""
    return marketing_service.delete_sale_program(program_id=program_id, db=db, user=user)

@router.get('/campaigns', dependencies=allow('marketing', 'phan-tich'))
def campaigns(db=Depends(get_db)):
    return marketing_service.campaigns(db=db)

@router.post('/campaigns', dependencies=allow('marketing'), status_code=201)
def create_campaign(payload: CampaignIn, db=Depends(get_db), user=Depends(admin_user)):
    return marketing_service.create_campaign(payload=payload, db=db, user=user)

@router.put('/campaigns/{campaign_id}', dependencies=allow('marketing'))
def edit_campaign(campaign_id: int, payload: CampaignIn, db=Depends(get_db), user=Depends(admin_user)):
    return marketing_service.edit_campaign(campaign_id=campaign_id, payload=payload, db=db, user=user)

@router.delete('/campaigns/{campaign_id}', dependencies=allow('marketing'))
def delete_campaign(campaign_id: int, db=Depends(get_db), user=Depends(admin_user)):
    return marketing_service.delete_campaign(campaign_id=campaign_id, db=db, user=user)

@router.get('/campaigns/{campaign_id}/audience', dependencies=allow('marketing'))
def campaign_audience(campaign_id: int, db=Depends(get_db)):
    """How many people the campaign reaches now, and the first five addresses, partly hidden."""
    from app.services.content.campaigns import AUDIENCES, masked, recipients
    campaign = campaign_or_404(db, campaign_id)
    found = recipients(db, campaign.audience)
    return {'audience': campaign.audience, 'label': AUDIENCES.get(campaign.audience, campaign.audience), 'count': len(found), 'sample': [masked(e) for e in found[:5]]}

@router.post('/campaigns/{campaign_id}/send', dependencies=allow('marketing'))
def send_campaign(campaign_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """SIMULATED send: marks the campaign sent with its number of recipients. No e-mail is sent (AGENTS §9)."""
    return marketing_service.send_campaign(campaign_id=campaign_id, db=db, user=user)
