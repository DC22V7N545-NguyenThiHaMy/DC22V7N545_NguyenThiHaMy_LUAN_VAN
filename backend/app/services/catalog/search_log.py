"""Searches made on the products page, kept for the admin's "Từ khóa tìm kiếm nhiều" (plan 2026-12-03-admin-dashboard-charts).

Anonymous on purpose: a row holds the words, the mode (keyword or AI), how many designs were found and a 16-character hash
of the browser or account id. The hash only lets the same search, repeated by the same browser within 30 minutes, count
once. It is keyed with a random salt that lives only in this process's memory, so a stored hash cannot be matched to an
account by hashing every id (after a restart a repeat may count once more, which is harmless).
Keywords are grouped by their folded form (app.services.catalog.search.fold), so "Váy", "vay" and " VÁY " are one keyword, shown
in the spelling typed most often.
"""
import hashlib
import hmac
import secrets
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from sqlalchemy import select
from app.models import SearchLog, now
from app.services.catalog.search import fold

REPEAT_WINDOW = timedelta(minutes=30)
_SALT = secrets.token_bytes(32)


def visitor_hash(key: str) -> str:
    return hmac.new(_SALT, key.encode('utf-8'), hashlib.sha256).hexdigest()[:16]


def record(db, query: str, mode: str, results: int, visitor_key: str, simulated: bool = False, at: datetime | None = None) -> bool:
    """Adds one search unless it is a repeat; returns whether a row was added. The caller commits."""
    query = ' '.join(query.split())[:80]
    key = fold(query)[:80]
    if len(key) < 2:
        return False
    who, when = visitor_hash(visitor_key), at or now()
    repeat = db.scalar(select(SearchLog.id).where(SearchLog.visitor_hash == who, SearchLog.query_key == key, SearchLog.mode == mode,
                                                  SearchLog.created_at > when - REPEAT_WINDOW, SearchLog.created_at <= when).limit(1))
    if repeat:
        return False
    db.add(SearchLog(query=query, query_key=key, mode=mode, results=results, visitor_hash=who, simulated=simulated, created_at=when))
    return True


def top_searches(db, since: datetime, until: datetime, limit: int = 8) -> dict:
    """The most searched keywords in [since, until): count, the share of those searches that found nothing, and totals."""
    rows = db.execute(select(SearchLog.query_key, SearchLog.query, SearchLog.results, SearchLog.simulated)
                      .where(SearchLog.created_at >= since, SearchLog.created_at < until).order_by(SearchLog.id)).all()
    counts, empty, spellings = Counter(), Counter(), defaultdict(Counter)
    for key, query, results, _ in rows:
        counts[key] += 1
        spellings[key][query] += 1
        if not results: empty[key] += 1
    ranked = sorted(counts.items(), key=lambda item: (-item[1], item[0]))[:limit]
    return {'top': [{'query': spellings[key].most_common(1)[0][0], 'count': count, 'zero_share': empty[key] / count} for key, count in ranked],
            'searches': len(rows), 'zero_results': sum(empty.values()), 'simulated': any(r[3] for r in rows)}

