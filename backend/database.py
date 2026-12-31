"""Supabase access. The client is created on first use, so importing the app needs no database."""
from typing import Any

from backend.config import settings
from backend.errors import DatabaseUnavailable
from backend.observability import log_error

_client = None


def get_client():
    global _client
    if _client is None:
        if not settings.SUPABASE_URL or not settings.SUPABASE_KEY:
            raise DatabaseUnavailable("The database isn't set up: SUPABASE_URL and SUPABASE_KEY are missing.")
        from supabase import create_client

        _client = create_client(settings.SUPABASE_URL, settings.SUPABASE_KEY)
    return _client


def table(name: str):
    return get_client().table(name)


def run(query: Any) -> Any:
    """Execute a query. A failure is logged and raised, never passed off as an empty result."""
    try:
        return query.execute()
    except Exception as exc:
        log_error("database_error", error=str(exc), error_type=type(exc).__name__)
        raise DatabaseUnavailable("The database can't be reached right now.") from exc


def delete_rows(table_name: str, column: str, values: list) -> None:
    """Delete by id in batches, since the ids travel in the request's address."""
    for start in range(0, len(values), 100):
        run(table(table_name).delete().in_(column, values[start : start + 100]))
