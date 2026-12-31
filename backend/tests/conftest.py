import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend import database
from backend.config import settings
from backend.main import app
from backend.tests.fake_supabase import FakeSupabase

SHARED = json.loads((Path(__file__).parents[2] / "shared" / "tool-cases.json").read_text(encoding="utf-8"))


@pytest.fixture
def db(monkeypatch):
    fake = FakeSupabase()
    for position, item in enumerate(SHARED["menu"]):
        created = f"2026-01-01T00:00:{position:02d}+00:00"
        fake.tables["menu_items"].append({**item, "restaurant_id": SHARED["restaurant_id"], "created_at": created})
    for faq in SHARED["faqs"]:
        fake.tables["faqs"].append({**faq, "restaurant_id": SHARED["restaurant_id"], "created_at": "2026-01-01"})
    monkeypatch.setattr(database, "_client", fake)
    monkeypatch.setattr(settings, "API_KEY", "")
    return fake


@pytest.fixture
def client(db):
    return TestClient(app)
