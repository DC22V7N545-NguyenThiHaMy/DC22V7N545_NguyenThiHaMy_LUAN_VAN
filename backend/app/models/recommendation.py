"""Behaviour and AI: interactions, embeddings, recommendation logs and events, model runs and evaluations,
search log and assistant conversations."""
from datetime import datetime
from sqlalchemy import String, Text, Integer, Float, ForeignKey, DateTime, UniqueConstraint, CheckConstraint, Boolean, JSON
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, now


class AssistantConversation(Base):
    __tablename__ = 'assistant_conversations'
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    session_hash: Mapped[str | None] = mapped_column(ForeignKey('sessions.token_hash', ondelete='CASCADE'), index=True)
    guest_hash: Mapped[str | None] = mapped_column(String(64))
    state: Mapped[dict] = mapped_column(JSON)
    revision: Mapped[int] = mapped_column(Integer)
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)


class Interaction(Base):
    __tablename__ = 'interactions'
    __table_args__ = (
        UniqueConstraint('order_id', 'product_id', name='uq_interactions_order_product'),
        CheckConstraint("order_id IS NULL OR (interaction_type = 'purchase' AND coalesce(source, '') = 'checkout' AND purchase_order_code IS NOT NULL)",
                        name='ck_interactions_checkout_order'),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'), index=True)
    interaction_type: Mapped[str] = mapped_column(String(20))
    interaction_weight: Mapped[float] = mapped_column(Float)
    simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now, index=True)
    source: Mapped[str | None] = mapped_column(String(32), nullable=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey('orders.id', name='fk_interactions_order', ondelete='SET NULL'), nullable=True)
    purchase_order_code: Mapped[str | None] = mapped_column(String(32), nullable=True)


class ProductEmbedding(Base):
    __tablename__ = 'product_embeddings'
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'), primary_key=True)
    fingerprint: Mapped[str] = mapped_column(String(64))
    embedding_path: Mapped[str] = mapped_column(Text)
    model_version: Mapped[str] = mapped_column(String(200))
    image_available: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class RecommendationLog(Base):
    __tablename__ = 'recommendation_logs'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'))
    recommendation_method: Mapped[str] = mapped_column(String(30))
    score: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class RecEvent(Base):
    """Online evaluation log: a recommended product shown (impression) or clicked, with its slot, method and A/B group."""
    __tablename__ = 'rec_events'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey('users.id'), index=True, nullable=True)
    # Random per-browser id, so guests can be counted and assigned to an A/B group without an account.
    visitor: Mapped[str] = mapped_column(String(36), index=True)
    slot: Mapped[str] = mapped_column(String(20))
    method: Mapped[str] = mapped_column(String(30))
    product_id: Mapped[int] = mapped_column(ForeignKey('products.id'))
    event: Mapped[str] = mapped_column(String(12))
    position: Mapped[int] = mapped_column(Integer, default=0)
    experiment_group: Mapped[str | None] = mapped_column(String(1), nullable=True)
    simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now, index=True)


class ModelRun(Base):
    __tablename__ = 'model_runs'
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(50))
    status: Mapped[str] = mapped_column(String(20), default='running')
    message: Mapped[str] = mapped_column(Text, default='Đang xử lý…')
    result: Mapped[str] = mapped_column(Text, default='{}')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class ModelEvaluation(Base):
    __tablename__ = 'model_evaluations'
    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey('model_runs.id'))
    model_name: Mapped[str] = mapped_column(String(30))
    k: Mapped[int] = mapped_column(Integer)
    precision_at_k: Mapped[float] = mapped_column(Float)
    recall_at_k: Mapped[float] = mapped_column(Float)
    ndcg_at_k: Mapped[float] = mapped_column(Float)
    hit_rate_at_k: Mapped[float] = mapped_column(Float)
    coverage: Mapped[float] = mapped_column(Float)
    inference_time_ms: Mapped[float] = mapped_column(Float)
    evaluated_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class SearchLog(Base):
    """One search a shopper made on the products page (revision 0015, plan 2026-12-03-admin-dashboard-charts), for the admin's
    "Từ khóa tìm kiếm nhiều". Anonymous on purpose: no user id, only a short hash of the browser or account id, used to skip
    the same search repeated within 30 minutes."""
    __tablename__ = 'search_logs'
    id: Mapped[int] = mapped_column(primary_key=True)
    query: Mapped[str] = mapped_column(String(80))
    # Without accents, lower case, single spaces: "Váy", "vay" and " VÁY " count as one keyword.
    query_key: Mapped[str] = mapped_column(String(80), index=True)
    mode: Mapped[str] = mapped_column(String(10))
    results: Mapped[int] = mapped_column(Integer, default=0)
    visitor_hash: Mapped[str] = mapped_column(String(16))
    simulated: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now, index=True)
