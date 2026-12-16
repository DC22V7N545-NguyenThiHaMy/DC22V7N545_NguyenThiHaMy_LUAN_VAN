"""What the shop routes in app/routes/shop/assistant.py do: reads, writes and checks behind each endpoint."""
from hashlib import sha256


ASSISTANT_COOKIE = 'hyma_assistant_guest'

def assistant_owner(request, user):
    if user:
        return {'session_hash': sha256(request.cookies['hyma_session'].encode()).hexdigest(), 'guest_hash': None}
    guest = request.cookies.get(ASSISTANT_COOKIE, '')
    return {'session_hash': None, 'guest_hash': sha256(guest.encode()).hexdigest() if len(guest) == 32 else None}
