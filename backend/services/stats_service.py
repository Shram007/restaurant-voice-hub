from typing import Any, Dict, List, Optional

from backend import database as db
from backend.errors import NotFound
from backend.services.order_service import PLACED_STATUSES
from backend.services.time_window import resolve_time_window


def _seconds(duration: Any) -> Optional[int]:
    """Reads 154, "154" or "2:34"."""
    try:
        minutes, _, seconds = str(duration).rpartition(":")
        return int(minutes or 0) * 60 + int(seconds)
    except ValueError:
        return None


def summarize(orders: List[Dict[str, Any]], calls: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Dashboard figures. A call that placed an order and also asked for a person still counts once."""
    by_call: Dict[str, List[Dict[str, Any]]] = {}
    for call in calls:
        by_call.setdefault((call.get("data") or {}).get("call_id") or call["id"], []).append(call)

    def share(call_type: str) -> int:
        hits = sum(any(row["type"] == call_type for row in rows) for rows in by_call.values())
        return round(100 * hits / len(by_call)) if by_call else 0

    durations = [_seconds((row.get("data") or {}).get("duration")) for row in calls]
    durations = [d for d in durations if d is not None]
    average = round(sum(durations) / len(durations)) if durations else None

    placed = [o for o in orders if o["status"] in PLACED_STATUSES]
    revenue = round(sum(float(o["total"]) for o in placed), 2)
    return {
        "aiStatus": "online",
        "callsToday": len(by_call),
        "ordersToday": len(placed),
        "revenue": revenue,
        "avgOrderValue": round(revenue / len(placed), 2) if placed else 0,
        "conversionRate": share("order"),
        "avgCallDuration": f"{average // 60}:{average % 60:02d}" if average is not None else None,
        "fallbackRate": share("handoff"),
    }


class StatsService:
    @staticmethod
    def _flatten_call_log(record: Dict[str, Any]) -> Dict[str, Any]:
        payload = record.get("data")
        payload = payload if isinstance(payload, dict) else {}
        return {
            **record,
            "phone": payload.get("phone"),
            "duration": payload.get("duration"),
            "outcome": payload.get("outcome", record.get("type")),
            "transfer_reason": payload.get("reason"),
            "timestamp": record.get("created_at"),
        }

    @staticmethod
    def get_stats(restaurant_id: str) -> Dict[str, Any]:
        start, _ = resolve_time_window("today")

        def since_midnight(name: str) -> List[Dict[str, Any]]:
            return db.run(db.table(name).select("*").eq("restaurant_id", restaurant_id).gte("created_at", start)).data

        return summarize(since_midnight("orders"), since_midnight("call_logs"))

    @staticmethod
    def get_call_logs(
        restaurant_id: str,
        time_range: str = "today",
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        start, end = resolve_time_window(time_range, start_date, end_date)
        query = (
            db.table("call_logs")
            .select("*")
            .eq("restaurant_id", restaurant_id)
            .gte("created_at", start)
            .lte("created_at", end)
            .order("created_at", desc=True)
        )
        return [StatsService._flatten_call_log(record) for record in db.run(query).data]

    @staticmethod
    def get_call_detail(call_id: str, restaurant_id: str) -> Dict[str, Any]:
        data = db.run(db.table("call_logs").select("*").eq("id", call_id).eq("restaurant_id", restaurant_id)).data
        if not data:
            raise NotFound("Call not found")
        return StatsService._flatten_call_log(data[0])

    @staticmethod
    def get_faqs_list(restaurant_id: str) -> List[Dict[str, Any]]:
        return db.run(db.table("faqs").select("*").eq("restaurant_id", restaurant_id).order("created_at")).data

    @staticmethod
    def bulk_replace_faqs(restaurant_id: str, faqs: List[Dict[str, Any]]) -> Dict[str, Any]:
        new = [
            {"restaurant_id": restaurant_id, "question": faq["question"].strip(), "answer": faq["answer"].strip()}
            for faq in faqs
            if faq["question"].strip() and faq["answer"].strip()
        ]
        old = db.run(db.table("faqs").select("id").eq("restaurant_id", restaurant_id)).data
        if new:
            db.run(db.table("faqs").insert(new))
        db.delete_rows("faqs", "id", [r["id"] for r in old])
        return {"status": "success", "count": len(new)}
