"""The shopping assistant under /api/assistant."""
from hashlib import sha256
from secrets import token_urlsafe
from uuid import UUID
from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db
from app.schemas import AssistantIn
from app.services.accounts.auth import assistant_throttle, optional_user
from app.services.shop.assistant import ASSISTANT_COOKIE, assistant_owner

router = APIRouter(prefix='/api')

@router.post('/assistant', dependencies=[Depends(assistant_throttle)])
def assistant(payload: AssistantIn, request: Request, response: Response, user=Depends(optional_user), db: Session = Depends(get_db)):
    if 'conversation_id' not in payload.model_fields_set:
        from app.services.assistant.llm import reply
        return reply(db, payload.message, user, payload.viewed)

    from app.services.assistant.conversation import reply
    owner = assistant_owner(request, user)
    if not owner['session_hash'] and not owner['guest_hash']:
        guest = token_urlsafe(24)
        owner['guest_hash'] = sha256(guest.encode()).hexdigest()
        response.set_cookie(ASSISTANT_COOKIE, guest, httponly=True, secure=settings.cookie_secure,
                            samesite=settings.cookie_samesite, path='/api/assistant')
    return reply(db, str(payload.conversation_id) if payload.conversation_id else None, payload.message, user, payload.viewed, **owner)

@router.delete('/assistant/conversations/{conversation_id}', status_code=204, dependencies=[Depends(assistant_throttle)])
def reset_assistant(conversation_id: UUID, request: Request, user=Depends(optional_user), db: Session = Depends(get_db)):
    from app.services.assistant.conversation import forget
    forget(db, str(conversation_id), **assistant_owner(request, user))
    return Response(status_code=204)
