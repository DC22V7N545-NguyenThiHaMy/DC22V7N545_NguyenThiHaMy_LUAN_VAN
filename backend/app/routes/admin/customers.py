"""Admin API, group "Khách hàng" (/api/admin, admin session required; each route declares its permission group)."""
from fastapi import APIRouter, Depends, Query
from app.core.database import get_db
from app.schemas import AdminUserIn, AdminUserUpdate, PointAdjustIn, ReviewModerationIn, UserLockIn
from app.services.accounts.auth import admin_user
from app.services.accounts.permissions import allow
from app.services.admin import customers as customers_service
from app.services.admin.customers import shopper_or_404

router = APIRouter(prefix='/api/admin', dependencies=[Depends(admin_user)])

@router.get('/users', dependencies=allow('khach-hang', 'he-thong', 'marketing', 'phan-tich'))
def users(db=Depends(get_db)):
    return customers_service.users(db=db)

@router.post('/users', dependencies=allow('khach-hang', 'he-thong'), status_code=201)
def create_user(payload: AdminUserIn, db=Depends(get_db), user=Depends(admin_user)):
    """An account made by the admin: verified, never simulated, signs in with the password set here. Never a second admin."""
    return customers_service.create_user(payload=payload, db=db, user=user)

@router.put('/users/{user_id}', dependencies=allow('khach-hang', 'he-thong'))
def edit_user(user_id: int, payload: AdminUserUpdate, db=Depends(get_db), user=Depends(admin_user)):
    return customers_service.edit_user(user_id=user_id, payload=payload, db=db, user=user)

@router.post('/users/{user_id}/lock', dependencies=allow('khach-hang', 'he-thong'))
def lock_account(user_id: int, payload: UserLockIn, db=Depends(get_db), user=Depends(admin_user)):
    return customers_service.lock_account(user_id=user_id, payload=payload, db=db, user=user)

@router.post('/users/{user_id}/unlock', dependencies=allow('khach-hang', 'he-thong'))
def unlock_account(user_id: int, db=Depends(get_db), user=Depends(admin_user)):
    return customers_service.unlock_account(user_id=user_id, db=db, user=user)

@router.delete('/users/{user_id}', dependencies=allow('khach-hang', 'he-thong'))
def remove_user(user_id: int, db=Depends(get_db), user=Depends(admin_user)):
    return customers_service.remove_user(user_id=user_id, db=db, user=user)

@router.get('/newsletter', dependencies=allow('khach-hang', 'marketing'))
def newsletter_subscribers(db=Depends(get_db)):
    """Addresses signed up from the footer, newest first (the Người dùng section lists them)."""
    return customers_service.newsletter_subscribers(db=db)

@router.delete('/newsletter/{subscriber_id}', dependencies=allow('khach-hang', 'marketing'))
def remove_newsletter_subscriber(subscriber_id: int, db=Depends(get_db)):
    """Removes an address, e.g. when its owner asks to stop receiving the newsletter."""
    return customers_service.remove_newsletter_subscriber(subscriber_id=subscriber_id, db=db)

@router.get('/members', dependencies=allow('khach-hang'))
def members(db=Depends(get_db)):
    from app.services.commerce.points import RATE, TIERS, members as member_list
    return {'rate': RATE, 'tiers': [{'key': key, 'label': label, 'from': floor} for floor, key, label in reversed(TIERS)], 'members': member_list(db)}

@router.get('/members/{user_id}/points', dependencies=allow('khach-hang'))
def member_points(user_id: int, db=Depends(get_db)):
    from app.services.commerce.points import summary
    return summary(db, shopper_or_404(db, user_id))

@router.post('/members/{user_id}/points', status_code=201, dependencies=allow('khach-hang'))
def adjust_points(user_id: int, payload: PointAdjustIn, db=Depends(get_db), user=Depends(admin_user)):
    return customers_service.adjust_points(user_id=user_id, payload=payload, db=db, user=user)

@router.get('/interactions', dependencies=allow('khach-hang', 'ai'))
def interactions(db=Depends(get_db)):
    return customers_service.interactions(db=db)

@router.get('/interactions/summary', dependencies=allow('khach-hang', 'ai'))
def interactions_summary(days: int = Query(30, ge=7, le=365), db=Depends(get_db)):
    """Funnel by distinct people, events per day, and how events become training signal for CF."""
    return customers_service.interactions_summary(days=days, db=db)

@router.get('/reviews', dependencies=allow('khach-hang'))
def all_reviews(status: str = Query('', pattern='^(|published|pending|rejected)$'), db=Depends(get_db)):
    """#7: every review, newest first, with its design and its writer; #8 adds its status and the reports not yet handled."""
    return customers_service.all_reviews(status=status, db=db)

@router.delete('/reviews/{review_id}', dependencies=allow('khach-hang'))
def delete_review(review_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """#7: remove a review (simulated ones too, owner 05/12/2026) and its photo."""
    return customers_service.delete_review(review_id=review_id, db=db, user=user)

@router.post('/reviews/{review_id}/{action}', dependencies=allow('khach-hang'))
def moderate_review(review_id: int, action: str, db=Depends(get_db), user=Depends(admin_user)):
    """#8: approve (show), reject (hide) or keep (a reported review stays; its reports are closed). Each one closes the reports."""
    return customers_service.moderate_review(review_id=review_id, action=action, db=db, user=user)

@router.get('/review-reports', dependencies=allow('khach-hang'))
def review_reports(db=Depends(get_db)):
    """#8: the reports not yet handled, newest first, with who sent them and why."""
    return customers_service.review_reports(db=db)

@router.get('/review-moderation', dependencies=allow('khach-hang'))
def review_moderation(db=Depends(get_db)):
    from app.services.catalog.reviews import moderation_on
    return {'on': moderation_on(db)}

@router.put('/review-moderation', dependencies=allow('khach-hang'))
def save_review_moderation(payload: ReviewModerationIn, db=Depends(get_db), user=Depends(admin_user)):
    """#8: hold new reviews for approval, or show them at once (default, owner 05/12/2026)."""
    return customers_service.save_review_moderation(payload=payload, db=db, user=user)
