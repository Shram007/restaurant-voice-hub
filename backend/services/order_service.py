import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from backend import database as db
from backend.config import settings
from backend.errors import BadRequest, DatabaseUnavailable, NotFound
from backend.models import (
    EtaResponse,
    HandoffRequest,
    HandoffResponse,
    OrderConfirmRequest,
    OrderConfirmResponse,
    OrderCreateRequest,
    OrderResponse,
)
from backend.observability import log_error
from backend.services.menu_service import MenuService
from backend.services.time_window import resolve_time_window

PLACED_STATUSES = ("confirmed", "in_progress", "ready")


def order_totals(items: List[Dict[str, Any]]) -> Dict[str, float]:
    """Subtotal, tax and total. Worked out in whole cents, so the sum always adds up."""
    subtotal = sum(round(float(item["price"]) * 100) * item["quantity"] for item in items)
    rate = round(settings.TAX_RATE * 100_000)
    tax = (subtotal * rate + 50_000) // 100_000
    return {"subtotal": subtotal / 100, "tax": tax / 100, "total": (subtotal + tax) / 100}


def missing_fields(order: Dict[str, Any]) -> List[str]:
    return [field for field in ("customer_name", "phone", "items") if not order.get(field)]


class OrderService:
    @staticmethod
    def _find(order_id: str, restaurant_id: str) -> Dict[str, Any]:
        query = db.table("orders").select("*").eq("order_id", order_id).eq("restaurant_id", restaurant_id)
        data = db.run(query).data
        if not data:
            raise NotFound("Order not found")
        return data[0]

    @staticmethod
    def _eta_minutes(restaurant_id: str) -> int:
        """The base time, plus 2 minutes for each order confirmed in the last hour, up to 30 more."""
        one_hour_ago = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
        query = (
            db.table("orders")
            .select("order_id", count="exact")
            .eq("restaurant_id", restaurant_id)
            .eq("status", "confirmed")
            .gt("created_at", one_hour_ago)
        )
        return settings.BASE_ETA_MINUTES + min((db.run(query).count or 0) * 2, 30)

    @staticmethod
    def create_or_update_order(req: OrderCreateRequest) -> OrderResponse:
        if req.order_id:
            order = OrderService._find(req.order_id, req.restaurant_id)
        else:
            order = {
                "order_id": str(uuid.uuid4()),
                "restaurant_id": req.restaurant_id,
                "call_id": req.call_id,
                "status": "draft",
                "fulfillment": "pickup",
                "customer_name": None,
                "phone": None,
                "items": [],
                "notes": None,
            }

        errors: List[str] = []
        if order["status"] != "draft":
            errors.append(f"This order is already {order['status']}, so it can't be changed")
        else:
            for field in ("fulfillment", "customer_name", "phone", "notes"):
                value = getattr(req, field)
                if value is not None:
                    order[field] = value

            if req.items is not None:
                menu = {item.item_id: item for item in MenuService.get_menu(req.restaurant_id)}
                lines = []
                for line in req.items:
                    item = menu.get(line.item_id)
                    if item is None:
                        errors.append(f"Item {line.item_id} not found")
                    elif not item.availability:
                        errors.append(f"{item.name} is unavailable")
                    else:
                        lines.append({**line.model_dump(), "name": item.name, "price": item.price})
                order["items"] = lines

            order.update(order_totals(order["items"]))
            db.run(db.table("orders").upsert(order))

        return OrderResponse(
            order_id=order["order_id"],
            status=order["status"],
            subtotal=order["subtotal"],
            tax=order["tax"],
            total=order["total"],
            missing_fields=missing_fields(order),
            validation_errors=errors,
        )

    @staticmethod
    def get_eta(restaurant_id: str) -> EtaResponse:
        eta = OrderService._eta_minutes(restaurant_id)
        return EtaResponse(
            eta_minutes=eta,
            ready_time_iso=(datetime.now(timezone.utc) + timedelta(minutes=eta)).isoformat(),
            reason="Based on current kitchen load",
        )

    @staticmethod
    def confirm_order(req: OrderConfirmRequest) -> OrderConfirmResponse:
        order = OrderService._find(req.order_id, req.restaurant_id)
        eta = OrderService._eta_minutes(req.restaurant_id)

        if order["status"] == "cancelled":
            raise BadRequest("This order was cancelled")
        # An agent can call this twice. The second time changes nothing.
        if order["status"] == "draft":
            missing = missing_fields(order)
            if missing:
                raise BadRequest(f"Missing before this order can be confirmed: {', '.join(missing)}")
            db.run(db.table("orders").update({"status": "confirmed"}).eq("order_id", req.order_id))
            OrderService._log_call(
                req.restaurant_id,
                "order",
                {"call_id": order["call_id"], "order_id": req.order_id, "phone": order["phone"], "outcome": "order"},
            )

        return OrderConfirmResponse(
            confirmed=True,
            order_id=req.order_id,
            total=float(order["total"]),
            pickup_eta_minutes=eta,
            # No payment provider is connected, so customers pay at pickup whatever payment_mode says.
            payment_link=None,
        )

    @staticmethod
    def _log_call(restaurant_id: str, call_type: str, data: Dict[str, Any]) -> None:
        """The order is already saved here, so a failed log line must not undo it."""
        try:
            db.run(db.table("call_logs").insert({"restaurant_id": restaurant_id, "type": call_type, "data": data}))
        except DatabaseUnavailable:
            log_error("call_log_failed", restaurant_id=restaurant_id)

    @staticmethod
    def handoff_to_human(req: HandoffRequest) -> HandoffResponse:
        """Leaves a note for the staff. It doesn't connect the call to anyone."""
        db.run(
            db.table("call_logs").insert(
                {"restaurant_id": req.restaurant_id, "type": "handoff", "data": req.model_dump()}
            )
        )
        return HandoffResponse(
            transferred=False,
            message="Handoff requested; please call the restaurant directly.",
        )

    @staticmethod
    def get_orders(
        restaurant_id: str,
        time_range: str = "today",
        status: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        start, end = resolve_time_window(time_range, start_date, end_date)
        query = (
            db.table("orders")
            .select("*")
            .eq("restaurant_id", restaurant_id)
            .gte("created_at", start)
            .lte("created_at", end)
        )
        if status and status.lower() != "all":
            query = query.eq("status", status)
        return db.run(query.order("created_at", desc=True)).data
