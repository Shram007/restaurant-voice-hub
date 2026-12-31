from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class ModifierOption(BaseModel):
    name: str
    options: List[str]

class MenuItem(BaseModel):
    item_id: str
    name: str
    category: str
    price: float
    availability: bool
    modifiers: List[ModifierOption] = []

class MenuItemInput(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: str = Field(default="General", min_length=1, max_length=60)
    price: float = Field(ge=0, le=10000)
    availability: bool = True

class FAQItem(BaseModel):
    id: Optional[str] = None
    question: str
    answer: str

class MenuResponse(BaseModel):
    matches: List[MenuItem]
    faqs: List[FAQItem] = []
    notes: Optional[str] = None

class ModifierSelection(BaseModel):
    modifier_name: str
    option: str

class OrderItem(BaseModel):
    item_id: str
    quantity: int = Field(ge=1, le=99)
    modifier_selections: List[ModifierSelection] = []
    special_instructions: Optional[str] = None

class OrderCreateRequest(BaseModel):
    restaurant_id: str
    call_id: str
    order_id: Optional[str] = None
    # On an update, anything left out keeps its saved value. Items, when sent, are the whole list.
    fulfillment: Optional[Literal["pickup", "delivery"]] = None
    customer_name: Optional[str] = None
    phone: Optional[str] = None
    items: Optional[List[OrderItem]] = None
    notes: Optional[str] = None

class OrderResponse(BaseModel):
    order_id: str
    status: Literal["draft", "confirmed", "in_progress", "ready", "cancelled"]
    subtotal: float
    tax: float
    total: float
    missing_fields: List[str]
    validation_errors: List[str]

class EtaRequest(BaseModel):
    restaurant_id: str
    order_id: str

class EtaResponse(BaseModel):
    eta_minutes: int
    ready_time_iso: Optional[str] = None
    reason: str

class OrderConfirmRequest(BaseModel):
    restaurant_id: str
    order_id: str
    payment_mode: Literal["pay_at_pickup", "payment_link"] = "pay_at_pickup"

class OrderConfirmResponse(BaseModel):
    confirmed: bool
    order_id: str
    total: float
    pickup_eta_minutes: int
    payment_link: Optional[str] = None
    pos_provider: str = "none"
    pos_order_id: Optional[str] = None

class HandoffRequest(BaseModel):
    restaurant_id: str
    call_id: str
    reason: str
    order_id: Optional[str] = None
    summary_for_human: Optional[str] = None

class HandoffResponse(BaseModel):
    transferred: bool
    message: str

class AvailabilityUpdate(BaseModel):
    available: bool
