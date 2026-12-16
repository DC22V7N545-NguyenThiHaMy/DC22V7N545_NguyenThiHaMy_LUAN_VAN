"""Pydantic input models, one module per area (same areas as app/models). Every public name is re-exported here,
so `from app.schemas import ProductIn` works everywhere."""
from app.schemas.base import ImagePath, clean_email
from app.schemas.account import EmailIn, NewPassword, Register, AdminUserUpdate, AdminUserIn, UserLockIn, Login, VerifyEmail, ResendCode, ResetPassword, Profile, ChangeEmailStart, ChangeEmailConfirm, ChangePassword, AddressIn
from app.schemas.catalog import MAX_EXTRA_IMAGES, ReviewIn, clean_size, ProductIn, TaxonomyIn, ReviewReportIn, ReviewModerationIn, CollectionIn, CollectionProductsIn
from app.schemas.commerce import CartAdd, Quantity, CartVariantId, CartRemoveSelected, Checkout, SelectedCheckout, VietQREvidenceIn, PaymentConfirm, VoucherIn, OrderStatus, ReturnLineIn, ReturnIn, ReturnUpdate, WarrantyIn, WarrantyUpdate, PointAdjustIn
from app.schemas.inventory import ReceiptItemIn, ReceiptIn, IssueIn, CountItemIn, StocktakeIn, SupplierIn
from app.schemas.content import ContactIn, NewsletterIn, NoticeIn, StoreLocation, StoreInfoIn, SeoIn, InternalHref, ContentLink, HeroSlideIn, MenuLink, MenuCard, MenuIn, SiteContentIn, ArticleSectionIn, ArticleIn, ArticleCategoryIn, VN_TIME, SEGMENT_KEYS, SaleProgramIn, CampaignIn, NoticeSettingsIn, ThresholdsIn, StaticPageIn
from app.schemas.recommendation import InteractionIn, AISettings, RecMethod, ModelSettings, RecEventIn, RecEventBatch, SearchLogIn, AssistantIn, Experiment

__all__ = [
    'ImagePath', 'clean_email',
    'EmailIn', 'NewPassword', 'Register', 'AdminUserUpdate', 'AdminUserIn', 'UserLockIn', 'Login', 'VerifyEmail', 'ResendCode', 'ResetPassword', 'Profile', 'ChangeEmailStart', 'ChangeEmailConfirm', 'ChangePassword', 'AddressIn',
    'MAX_EXTRA_IMAGES', 'ReviewIn', 'clean_size', 'ProductIn', 'TaxonomyIn', 'ReviewReportIn', 'ReviewModerationIn', 'CollectionIn', 'CollectionProductsIn',
    'CartAdd', 'Quantity', 'CartVariantId', 'CartRemoveSelected', 'Checkout', 'SelectedCheckout', 'VietQREvidenceIn', 'PaymentConfirm', 'VoucherIn', 'OrderStatus', 'ReturnLineIn', 'ReturnIn', 'ReturnUpdate', 'WarrantyIn', 'WarrantyUpdate', 'PointAdjustIn',
    'ReceiptItemIn', 'ReceiptIn', 'IssueIn', 'CountItemIn', 'StocktakeIn', 'SupplierIn',
    'ContactIn', 'NewsletterIn', 'NoticeIn', 'StoreLocation', 'StoreInfoIn', 'SeoIn', 'InternalHref', 'ContentLink', 'HeroSlideIn', 'MenuLink', 'MenuCard', 'MenuIn', 'SiteContentIn', 'ArticleSectionIn', 'ArticleIn', 'ArticleCategoryIn', 'VN_TIME', 'SEGMENT_KEYS', 'SaleProgramIn', 'CampaignIn', 'NoticeSettingsIn', 'ThresholdsIn', 'StaticPageIn',
    'InteractionIn', 'AISettings', 'RecMethod', 'ModelSettings', 'RecEventIn', 'RecEventBatch', 'SearchLogIn', 'AssistantIn', 'Experiment',
]
