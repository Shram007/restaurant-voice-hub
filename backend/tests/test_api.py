from datetime import datetime, timedelta, timezone

import pytest

from backend import database
from backend.config import settings
from backend.services.stats_service import summarize
from backend.services.time_window import resolve_time_window

R = {"restaurant_id": "test_kitchen"}


def upload(client, text):
    return client.post("/menu/upload", data=R, files={"file": ("menu.csv", text.encode(), "text/csv")})


def names(client):
    return [item["name"] for item in client.get("/menu", params=R).json()]


@pytest.mark.parametrize("path", ["/stats", "/menu", "/orders", "/calls", "/faqs", "/tool/menu_search"])
def test_a_dead_database_is_an_error_not_an_empty_page(client, db, path):
    db.broken.update((table, "select") for table in db.tables)
    response = client.get(path, params=R)
    assert response.status_code == 503
    assert response.json()["detail"] == "The database can't be reached right now."


def test_missing_settings_are_explained(client, monkeypatch):
    monkeypatch.setattr(database, "_client", None)
    monkeypatch.setattr(settings, "SUPABASE_URL", "")
    assert "SUPABASE_URL" in client.get("/menu", params=R).json()["detail"]
    assert client.get("/health").json()["ok"] is True


def test_an_order_that_could_not_be_saved_is_an_error(client, db):
    db.broken.add(("orders", "upsert"))
    order = {**R, "call_id": "c", "items": [{"item_id": "m1", "quantity": 1}]}
    assert client.post("/tool/order_create_or_update", json=order).status_code == 503


def test_orders_stay_with_their_restaurant(client):
    order = {**R, "call_id": "c", "customer_name": "Sam", "phone": "555-0142", "items": [{"item_id": "m1", "quantity": 1}]}
    order_id = client.post("/tool/order_create_or_update", json=order).json()["order_id"]
    other = {"restaurant_id": "someone_else", "order_id": order_id}
    assert client.post("/tool/order_confirm", json=other).status_code == 404


def test_quantity_must_be_positive(client):
    order = {**R, "call_id": "c", "items": [{"item_id": "m1", "quantity": -2}]}
    assert client.post("/tool/order_create_or_update", json=order).status_code == 422


def test_uploading_a_menu_replaces_it_and_the_agent_sees_it_at_once(client):
    response = upload(client, "\ufeffName,Category,Price\nVeggie Burger,Burgers,$13.99\nCola,,2.5\n")
    assert response.json() == {"message": "Uploaded 2 items", "items_count": 2}
    assert names(client) == ["Veggie Burger", "Cola"]
    found = client.get("/tool/menu_search", params={**R, "query": "burgers"}).json()["matches"]
    assert [(m["name"], m["price"]) for m in found] == [("Veggie Burger", 13.99)]


@pytest.mark.parametrize(
    "text, message",
    [
        ("name,category,price\n", "no menu items"),
        ("title,cost\nSoup,4\n", "needs a name and a price column"),
        ("name,price\nSoup,4\nStew,free\n", "row 3 (Stew) has no valid price"),
        ("name,price\nSoup,-4\n", "row 2 (Soup) has no valid price"),
    ],
)
def test_a_bad_csv_leaves_the_menu_alone(client, text, message):
    before = names(client)
    response = upload(client, text)
    assert response.status_code == 400
    assert message in response.json()["detail"]
    assert names(client) == before


def test_a_failed_upload_keeps_the_old_menu(client, db):
    before = names(client)
    db.broken.add(("menu_items", "insert"))
    assert upload(client, "name,price\nSoup,4\n").status_code == 503
    assert names(client) == before


def test_menu_items_can_be_added_edited_and_deleted(client):
    soup = client.post("/menu", params=R, json={"name": "Soup", "category": "Starters", "price": 6}).json()
    path = f"/menu/{soup['item_id']}"
    edited = client.put(path, params=R, json={"name": "Soup", "category": "Starters", "price": 7, "availability": False})
    assert (edited.json()["price"], edited.json()["availability"]) == (7, False)
    assert client.put(f"{path}/availability", json={"available": True}).status_code == 200
    assert client.delete(path, params={"restaurant_id": "someone_else"}).status_code == 404
    assert client.delete(path, params=R).status_code == 200
    assert client.delete(path, params=R).status_code == 404


def test_faqs_are_replaced_and_blank_ones_dropped(client):
    faqs = [{"question": "Parking?", "answer": "Behind the building."}, {"question": " ", "answer": "x"}]
    assert client.put("/faqs/bulk", params=R, json=faqs).json()["count"] == 1
    assert [f["question"] for f in client.get("/faqs", params=R).json()] == ["Parking?"]


def test_the_dashboard_counts_calls_orders_and_handoffs(client):
    order = {**R, "call_id": "c1", "customer_name": "Sam", "phone": "555-0142", "items": [{"item_id": "m1", "quantity": 1}]}
    order_id = client.post("/tool/order_create_or_update", json=order).json()["order_id"]
    client.post("/tool/order_create_or_update", json={**R, "call_id": "c2", "items": []})
    client.post("/tool/order_confirm", json={**R, "order_id": order_id})
    client.post("/tool/handoff_to_human", json={**R, "call_id": "c3", "reason": "Allergy question"})

    stats = client.get("/stats", params=R).json()
    assert stats == {
        "aiStatus": "online",
        "callsToday": 2,
        "ordersToday": 1,
        "revenue": 18.5,
        "avgOrderValue": 18.5,
        "conversionRate": 50,
        "avgCallDuration": None,
        "fallbackRate": 50,
    }
    calls = client.get("/calls", params=R).json()
    assert {c["outcome"] for c in calls} == {"order", "handoff"}
    detail = client.get(f"/calls/{calls[0]['id']}", params=R).json()
    assert detail["transfer_reason"] == "Allergy question"


def test_one_call_with_an_order_and_a_handoff_counts_once():
    calls = [
        {"id": "1", "type": "order", "data": {"call_id": "a", "duration": "2:00"}},
        {"id": "2", "type": "handoff", "data": {"call_id": "a", "duration": 60}},
    ]
    stats = summarize([], calls)
    assert (stats["callsToday"], stats["conversionRate"], stats["fallbackRate"]) == (1, 100, 100)
    assert stats["avgCallDuration"] == "1:30"


def test_order_filters(client, db):
    now = datetime.now(timezone.utc)
    for order_id, days, status in [("new", 0, "confirmed"), ("old", 3, "confirmed"), ("draft", 3, "draft")]:
        created = (now - timedelta(days=days)).isoformat()
        db.tables["orders"].append({**R, "order_id": order_id, "status": status, "created_at": created})

    def ids(**params):
        return [o["order_id"] for o in client.get("/orders", params={**R, **params}).json()]

    assert ids(range="today") == ["new"]
    assert ids(range="week", status="confirmed") == ["new", "old"]
    window = {"start_date": (now - timedelta(days=4)).isoformat(), "end_date": (now - timedelta(days=2)).isoformat()}
    assert set(ids(range="custom", **window)) == {"old", "draft"}


def test_today_starts_at_midnight_where_the_restaurant_is(monkeypatch):
    now = datetime(2026, 7, 2, 1, 30, tzinfo=timezone.utc)
    assert resolve_time_window(now=now)[0] == "2026-07-02T00:00:00+00:00"
    monkeypatch.setattr(settings, "TIMEZONE", "America/New_York")
    assert resolve_time_window(now=now)[0] == "2026-07-01T04:00:00+00:00"


def test_an_api_key_locks_the_dashboard_and_the_tools(client, monkeypatch):
    monkeypatch.setattr(settings, "API_KEY", "test-key")
    assert client.get("/orders", params=R).status_code == 401
    assert client.get("/tool/menu_search", params=R).status_code == 401
    assert client.get("/orders", params=R, headers={"X-API-Key": "wrong"}).status_code == 401
    assert client.get("/orders", params=R, headers={"X-API-Key": "test-key"}).status_code == 200
    assert client.get("/health").status_code == 200
