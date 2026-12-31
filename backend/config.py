import os

from dotenv import load_dotenv

load_dotenv()


class Settings:
    SUPABASE_URL: str = os.environ.get("SUPABASE_URL", "")
    # The service key bypasses row level security, so it belongs on the server only.
    SUPABASE_KEY: str = os.environ.get("SUPABASE_SERVICE_KEY") or os.environ.get("SUPABASE_KEY", "")

    # When set, every tool and dashboard request must send it as X-API-Key.
    API_KEY: str = os.environ.get("API_KEY", "")
    ALLOWED_ORIGINS: list = [
        origin.strip() for origin in os.environ.get("ALLOWED_ORIGINS", "*").split(",") if origin.strip()
    ]

    DEFAULT_RESTAURANT_ID: str = "demo_restaurant"
    TAX_RATE: float = 0.08875

    # "Today" on the dashboard starts at midnight in this zone.
    TIMEZONE: str = os.environ.get("RESTAURANT_TIMEZONE", "UTC")

    BASE_ETA_MINUTES: int = int(os.environ.get("BASE_ETA_MINUTES", "30"))


settings = Settings()
