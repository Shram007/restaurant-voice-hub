from datetime import datetime, timedelta, timezone
from typing import Optional, Tuple
from zoneinfo import ZoneInfo

from backend.config import settings


def _parse_iso(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def resolve_time_window(
    time_range: str = "today",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    now: Optional[datetime] = None,
) -> Tuple[str, str]:
    """Start and end of a dashboard range, as UTC ISO strings."""
    now = now or datetime.now(timezone.utc)
    days = {"week": 7, "month": 30, "year": 365}

    start = _parse_iso(start_date) if time_range == "custom" else None
    if start:
        end = _parse_iso(end_date) or now
    elif time_range in days:
        start, end = now - timedelta(days=days[time_range]), now
    else:
        local = now.astimezone(ZoneInfo(settings.TIMEZONE))
        start, end = local.replace(hour=0, minute=0, second=0, microsecond=0), now

    return start.astimezone(timezone.utc).isoformat(), end.astimezone(timezone.utc).isoformat()
