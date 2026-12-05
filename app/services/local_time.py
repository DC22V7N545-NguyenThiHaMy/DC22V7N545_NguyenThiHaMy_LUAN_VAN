"""Report days in Việt Nam time (plan 2026-12-02-report-days-in-vietnam-time).

Times stay stored as naive UTC (`app.models.now()`); only the admin's reports cut days at midnight in Việt Nam
(UTC+7, no daylight saving), so an order placed at 06:30 on the 2nd counts on the 2nd, not on the 1st.
The recommenders keep folding same-day interactions by UTC day: changing that would change their input.
"""
from datetime import date, datetime, time, timedelta

from app.models import now

OFFSET = timedelta(hours=7)


def local_today() -> date:
    """Today's date in Việt Nam."""
    return (now() + OFFSET).date()


def local_date(moment: datetime) -> date:
    """The Việt Nam date of a stored (naive UTC) time."""
    return (moment + OFFSET).date()


def day_start_utc(day: date) -> datetime:
    """Midnight of `day` in Việt Nam, as the naive UTC time it is stored as."""
    return datetime.combine(day, time()) - OFFSET
