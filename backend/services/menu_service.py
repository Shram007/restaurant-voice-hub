import csv
import io
import math
import uuid
from typing import Any, Dict, List, Optional

from backend import database as db
from backend.errors import BadRequest, NotFound
from backend.models import FAQItem, MenuItem, MenuItemInput, MenuResponse, ModifierOption
from backend.services.text_match import key_words, word_matches

MAX_CSV_BYTES = 1_000_000
MAX_CSV_ROWS = 1000


def _to_item(record: Dict[str, Any]) -> MenuItem:
    return MenuItem(
        item_id=record["item_id"],
        name=record["name"],
        category=record["category"],
        price=record["price"],
        availability=record["availability"],
        modifiers=[ModifierOption(**m) for m in record.get("modifiers") or []],
    )


def parse_menu_csv(content: bytes) -> List[Dict[str, Any]]:
    """Read name, category and price from a CSV. Any bad row rejects the file, so a menu is never half loaded."""
    if len(content) > MAX_CSV_BYTES:
        raise BadRequest("That file is over 1 MB.")
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise BadRequest("Save the file as a UTF-8 CSV and try again.") from exc

    reader = csv.DictReader(io.StringIO(text))
    headers = {(h or "").strip().lower(): h for h in reader.fieldnames or []}
    missing = [h for h in ("name", "price") if h not in headers]
    if missing:
        raise BadRequest(f"The CSV needs a {' and a '.join(missing)} column.")

    items, problems = [], []
    for row_number, row in enumerate(reader, start=2):
        name = (row.get(headers["name"]) or "").strip()
        price_text = (row.get(headers["price"]) or "").strip().lstrip("$").replace(",", "")
        category = (row.get(headers["category"]) or "").strip() if "category" in headers else ""
        if not name and not price_text and not category:
            continue
        try:
            price = float(price_text)
        except ValueError:
            price = math.nan
        if not name:
            problems.append(f"row {row_number} has no name")
        elif not math.isfinite(price) or price < 0:
            problems.append(f"row {row_number} ({name}) has no valid price")
        else:
            items.append({"name": name, "category": category or "General", "price": round(price, 2)})

    if problems:
        more = f", and {len(problems) - 3} more" if len(problems) > 3 else ""
        raise BadRequest(f"Nothing was changed: {', '.join(problems[:3])}{more}.")
    if not items:
        raise BadRequest("The CSV has no menu items, so nothing was changed.")
    if len(items) > MAX_CSV_ROWS:
        raise BadRequest(f"The CSV has over {MAX_CSV_ROWS} items.")
    return items


class MenuService:
    @staticmethod
    def get_menu(restaurant_id: str) -> List[MenuItem]:
        response = db.run(db.table("menu_items").select("*").eq("restaurant_id", restaurant_id).order("created_at"))
        return [_to_item(record) for record in response.data]

    @staticmethod
    def search_menu(restaurant_id: str, query: Optional[str] = None, limit: int = 20) -> MenuResponse:
        items = MenuService.get_menu(restaurant_id)
        wanted = key_words(query or "")
        if not wanted:
            return MenuResponse(matches=items[:limit], notes="Listing full menu")

        def fits(item: MenuItem) -> bool:
            have = key_words(f"{item.name} {item.category}")
            return all(any(word_matches(w, h) for h in have) for w in wanted)

        matches = [item for item in items if fits(item)]
        faqs = MenuService.search_faqs(restaurant_id, wanted)
        notes = f"Found {len(matches)} items and {len(faqs)} answers for '{query}'"
        return MenuResponse(matches=matches[:limit], faqs=faqs, notes=notes)

    @staticmethod
    def search_faqs(restaurant_id: str, wanted: List[str]) -> List[FAQItem]:
        records = db.run(db.table("faqs").select("*").eq("restaurant_id", restaurant_id)).data
        scored = []
        for position, record in enumerate(records):
            have = key_words(record["question"])
            score = sum(any(word_matches(w, h) for h in have) for w in wanted)
            if score:
                scored.append((-score, position, record))
        return [
            FAQItem(id=str(record["id"]), question=record["question"], answer=record["answer"])
            for _, _, record in sorted(scored, key=lambda s: s[:2])[:3]
        ]

    @staticmethod
    def add_item(restaurant_id: str, item: MenuItemInput) -> MenuItem:
        record = {"item_id": uuid.uuid4().hex[:12], "restaurant_id": restaurant_id, "modifiers": [], **item.model_dump()}
        return _to_item(db.run(db.table("menu_items").insert(record)).data[0])

    @staticmethod
    def update_item(restaurant_id: str, item_id: str, item: MenuItemInput) -> MenuItem:
        query = db.table("menu_items").update(item.model_dump()).eq("item_id", item_id).eq("restaurant_id", restaurant_id)
        data = db.run(query).data
        if not data:
            raise NotFound("Item not found")
        return _to_item(data[0])

    @staticmethod
    def delete_item(restaurant_id: str, item_id: str) -> Dict[str, Any]:
        query = db.table("menu_items").delete().eq("item_id", item_id).eq("restaurant_id", restaurant_id)
        if not db.run(query).data:
            raise NotFound("Item not found")
        return {"status": "success", "item_id": item_id}

    @staticmethod
    def update_availability(item_id: str, available: bool) -> Dict[str, Any]:
        response = db.run(db.table("menu_items").update({"availability": available}).eq("item_id", item_id))
        if not response.data:
            raise NotFound("Item not found")
        return {"status": "success", "item_id": item_id, "available": available}

    @staticmethod
    def replace_menu(content: bytes, restaurant_id: str) -> Dict[str, Any]:
        records = [
            {
                "item_id": uuid.uuid4().hex[:12],
                "restaurant_id": restaurant_id,
                "availability": True,
                "modifiers": [],
                **item,
            }
            for item in parse_menu_csv(content)
        ]
        # The new menu goes in before the old one comes out, so a failure never leaves the agent with no menu.
        old = db.run(db.table("menu_items").select("item_id").eq("restaurant_id", restaurant_id)).data
        db.run(db.table("menu_items").insert(records))
        db.delete_rows("menu_items", "item_id", [r["item_id"] for r in old])
        return {"message": f"Uploaded {len(records)} items", "items_count": len(records)}
