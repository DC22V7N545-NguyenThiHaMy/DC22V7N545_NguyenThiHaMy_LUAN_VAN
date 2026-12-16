"""Shared by every model module: the declarative Base and `now()` (UTC, naive) for timestamps."""
from datetime import datetime, timezone

from app.core.database import Base

__all__ = ['Base', 'now']


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)
