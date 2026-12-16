"""The shopper's account under /api: profile and avatar, own reviews, points, addresses, notifications; contact form
and newsletter."""
from PIL import Image, ImageOps
from fastapi import APIRouter, Depends, File, Request, UploadFile
from sqlalchemy.orm import Session
from app.core.config import ROOT
from app.core.database import get_db
from app.schemas import AddressIn, ContactIn, NewsletterIn, Profile
from app.services.accounts.auth import current_user, optional_user, public_user
from app.services.catalog.media import read_image
from app.services.shop import account as account_service
from app.services.shop.account import address_book, set_avatar

router = APIRouter(prefix='/api')

@router.put('/profile')
def profile(payload: Profile, user=Depends(current_user), db: Session = Depends(get_db)):
    return account_service.profile(payload=payload, user=user, db=db)

@router.post('/profile/avatar')
async def upload_avatar(file: UploadFile = File(...), user=Depends(current_user), db: Session = Depends(get_db)):
    import secrets
    image = await read_image(file)
    # Phones store portrait photos sideways plus an EXIF flag; the flag does not survive the re-encode, so it is applied here.
    image = ImageOps.fit(ImageOps.exif_transpose(image), (512, 512), Image.Resampling.LANCZOS)
    folder = ROOT / 'app/static/uploads/avatars'
    folder.mkdir(parents=True, exist_ok=True)
    # Re-encoded to JPEG under a random name: nothing from the uploaded file name or metadata (such as GPS) is kept.
    filename = secrets.token_hex(16) + '.jpg'
    image.save(folder / filename, 'JPEG', quality=88)
    set_avatar(db, user, '/static/uploads/avatars/' + filename)
    return public_user(user)

@router.delete('/profile/avatar')
def delete_avatar(user=Depends(current_user), db: Session = Depends(get_db)):
    set_avatar(db, user, None)
    return public_user(user)

@router.get('/my/reviews')
def my_reviews(user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.catalog.reviews import mine
    return mine(db, user)

@router.get('/points')
def my_points(user=Depends(current_user), db: Session = Depends(get_db)):
    from app.services.commerce.points import summary
    return summary(db, user)

@router.get('/addresses')
def my_addresses(user=Depends(current_user), db: Session = Depends(get_db)):
    return address_book(db, user)

@router.post('/addresses', status_code=201)
def add_address(payload: AddressIn, user=Depends(current_user), db: Session = Depends(get_db)):
    return account_service.add_address(payload=payload, user=user, db=db)

@router.put('/addresses/{address_id}')
def edit_address(address_id: int, payload: AddressIn, user=Depends(current_user), db: Session = Depends(get_db)):
    return account_service.edit_address(address_id=address_id, payload=payload, user=user, db=db)

@router.post('/addresses/{address_id}/default')
def default_address(address_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    return account_service.default_address(address_id=address_id, user=user, db=db)

@router.delete('/addresses/{address_id}')
def delete_address(address_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    return account_service.delete_address(address_id=address_id, user=user, db=db)

@router.get('/notifications')
def notifications(user=Depends(current_user), db: Session = Depends(get_db)):
    return account_service.notifications(user=user, db=db)

@router.post('/notifications/read')
def notifications_read(user=Depends(current_user), db: Session = Depends(get_db)):
    return account_service.notifications_read(user=user, db=db)

@router.post('/contact', status_code=202)
def contact(payload: ContactIn, request: Request, user=Depends(optional_user), db: Session = Depends(get_db)):
    """Send the shop's administrators an in-app notification, and email when SMTP is configured.
    Nothing is stored when the hidden "website" field is filled, which only bots do."""
    return account_service.contact(payload=payload, request=request, user=user, db=db)

@router.post('/newsletter', status_code=201)
def newsletter(payload: NewsletterIn, request: Request, user=Depends(optional_user), db: Session = Depends(get_db)):
    """Footer sign-up for the newsletter: the address is stored once (lower case); signing up again is not an error.
    Nothing is stored when the hidden "website" field is filled, which only bots do. The shop sends no newsletter yet."""
    return account_service.newsletter(payload=payload, request=request, user=user, db=db)
