"""SQLAlchemy models (PostgreSQL 17, SQLite for tests), one module per area. Every table, `Base` and `now()` are
re-exported here, so `from app.models import Product, now` works everywhere. Importing this package registers all
tables on Base.metadata (create_all, Alembic)."""
from app.models.base import Base, now
from app.models.account import User, Session, MobileOAuth, EmailCode, Notification, NewsletterSubscriber, StaffRole, Address
from app.models.catalog import Category, Brand, Product, ProductImage, ProductVariant, Review, ReviewReport, Collection, CollectionProduct
from app.models.commerce import Favorite, Cart, CartItem, Order, VietQRReconciliation, OrderEvent, Voucher, OrderItem, WarrantyRequest, ReturnRequest, ReturnItem, PointEntry
from app.models.inventory import StockReceipt, StockReceiptItem, StockIssue, StockIssueItem, Stocktake, StocktakeItem, Supplier
from app.models.content import Setting, Article, SaleProgram, SaleProgramProduct, EmailCampaign, StaticPage
from app.models.recommendation import AssistantConversation, Interaction, ProductEmbedding, RecommendationLog, RecEvent, ModelRun, ModelEvaluation, SearchLog

__all__ = ['Base', 'now',
           'User', 'Session', 'MobileOAuth', 'EmailCode', 'Notification', 'NewsletterSubscriber', 'StaffRole', 'Address',
           'Category', 'Brand', 'Product', 'ProductImage', 'ProductVariant', 'Review', 'ReviewReport', 'Collection', 'CollectionProduct',
           'Favorite', 'Cart', 'CartItem', 'Order', 'VietQRReconciliation', 'OrderEvent', 'Voucher', 'OrderItem', 'WarrantyRequest', 'ReturnRequest', 'ReturnItem', 'PointEntry',
           'StockReceipt', 'StockReceiptItem', 'StockIssue', 'StockIssueItem', 'Stocktake', 'StocktakeItem', 'Supplier',
           'Setting', 'Article', 'SaleProgram', 'SaleProgramProduct', 'EmailCampaign', 'StaticPage',
           'AssistantConversation', 'Interaction', 'ProductEmbedding', 'RecommendationLog', 'RecEvent', 'ModelRun', 'ModelEvaluation', 'SearchLog']
