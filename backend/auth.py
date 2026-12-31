import hmac
from typing import Optional

from fastapi import Header, HTTPException

from backend.config import settings


def require_api_key(x_api_key: Optional[str] = Header(None)) -> None:
    """Checks X-API-Key when the server has an API_KEY. Without one, the API is open."""
    if settings.API_KEY and not hmac.compare_digest((x_api_key or "").encode(), settings.API_KEY.encode()):
        raise HTTPException(status_code=401, detail="Missing or wrong X-API-Key header.")
