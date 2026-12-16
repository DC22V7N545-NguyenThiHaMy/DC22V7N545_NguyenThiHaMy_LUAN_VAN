"""Behaviour and AI: interactions, AI and model settings, recommendation events, search log, assistant, A/B test."""
from typing import Annotated, Literal
from uuid import UUID
from pydantic import BaseModel, Field, field_validator, model_validator


class InteractionIn(BaseModel):
    product_id: int
    interaction_type: Literal['view'] = 'view'


class AISettings(BaseModel):
    alpha: float = Field(ge=0, le=1)


RecMethod = Literal['hybrid', 'collaborative', 'als', 'ease', 'rp3beta', 'clip']


class ModelSettings(BaseModel):
    engine: Literal['collaborative', 'als', 'ease', 'rp3beta']
    gamma: float = Field(ge=0.05, le=1)
    als_factors: int = Field(ge=2, le=256)
    als_regularization: float = Field(gt=0, le=1000)
    als_confidence: float = Field(gt=0, le=200)
    ease_regularization: float = Field(gt=0, le=100000)
    rp3_alpha: float = Field(ge=0.1, le=2)
    rp3_beta: float = Field(ge=0, le=1)
    markov_weight: float = Field(default=0.2, ge=0, le=1)
    text_weight: float = Field(default=0.2, ge=0, le=1)
    # CLIP fusion weight of the image vector; omitted (as the admin form does) keeps the stored value.
    image_weight: float | None = Field(default=None, ge=0, le=1)
    cold_ramp: bool | None = None   # thesis rule alpha * min(1, n / 5); omitted keeps the stored value
    mmr_lambda: float | None = Field(default=None, ge=0, le=1)   # MMR diversification, 1 = off; omitted keeps the stored value


class RecEventIn(BaseModel):
    slot: Literal['for_you', 'pick', 'home', 'similar', 'also', 'detail', 'outfit', 'search', 'session']
    method: str = Field(pattern=r'^[a-z_]{2,30}$')
    product_id: int
    # dismiss / restore: the shopper's "không quan tâm" and its undo (app/services/recommendation/feedback.py).
    event: Literal['impression', 'click', 'dismiss', 'restore']
    position: int = Field(default=0, ge=0, le=200)


class RecEventBatch(BaseModel):
    visitor: str = Field(pattern=r'^[A-Za-z0-9-]{8,36}$')
    events: list[RecEventIn] = Field(min_length=1, max_length=60)


class SearchLogIn(BaseModel):
    """A search the shopper made on the products page, sent once the words have stayed the same for a moment (plan
    2026-12-03-admin-dashboard-charts). `results`: how many designs the search found."""
    q: str = Field(min_length=2, max_length=80)
    mode: Literal['keyword', 'ai']
    results: int = Field(ge=0, le=100000)
    visitor: str = Field(pattern=r'^[A-Za-z0-9-]{8,36}$')

    @field_validator('q')
    @classmethod
    def tidy(cls, value: str) -> str:
        value = ' '.join(value.split())
        if len(value) < 2: raise ValueError('Từ khóa quá ngắn.')
        return value


class AssistantIn(BaseModel):
    """One message to the shop assistant (plan 2026-12-02-shop-assistant-chatbot). `viewed`: the designs this browser
    viewed lately (hyma_recent), only used to suggest something to a guest; a signed-in shopper is read from the session."""
    message: str = Field(min_length=1, max_length=500)
    viewed: list[Annotated[int, Field(ge=1)]] = Field(default_factory=list, max_length=10)
    conversation_id: UUID | None = None

    @field_validator('message')
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = ' '.join(value.split())
        if not value: raise ValueError('Bạn hãy nhập câu hỏi.')
        return value


class Experiment(BaseModel):
    enabled: bool
    a: RecMethod = 'hybrid'
    b: RecMethod = 'collaborative'
    name: str = Field(default='', max_length=80)
    hypothesis: str = Field(default='', max_length=400)

    @model_validator(mode='after')
    def different_arms(self):
        if self.a == self.b:
            raise ValueError('Hai nhóm A/B phải dùng hai phương pháp khác nhau')
        return self
