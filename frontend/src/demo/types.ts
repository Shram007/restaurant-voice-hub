export type Restaurant = { id: string; name: string };

export type MenuItem = {
  item_id: string;
  name: string;
  category: string;
  price: number;
  availability: boolean;
  modifiers: { name: string; options: string[] }[];
};

export type MenuItemInput = Pick<MenuItem, "name" | "category" | "price" | "availability">;

export type Faq = { id: string; question: string; answer: string };

export type OrderStatus = "draft" | "confirmed" | "in_progress" | "ready" | "cancelled";

export type OrderLine = {
  item_id: string;
  quantity: number;
  name: string;
  price: number;
  special_instructions?: string | null;
};

export type Order = {
  order_id: string;
  restaurant_id: string;
  call_id: string | null;
  status: OrderStatus;
  fulfillment: "pickup" | "delivery";
  customer_name: string | null;
  phone: string | null;
  items: OrderLine[];
  notes: string | null;
  subtotal: number;
  tax: number;
  total: number;
  created_at: string;
};

export type TranscriptLine = { role: "agent" | "caller"; text: string };

export type CallType = "order" | "handoff" | "question";

export type CallData = {
  call_id: string;
  order_id?: string | null;
  phone?: string | null;
  duration?: string | null;
  outcome?: CallType;
  reason?: string;
  summary_for_human?: string | null;
  transcript?: TranscriptLine[];
  tools?: string[];
};

export type CallLog = {
  id: string;
  restaurant_id: string;
  type: CallType;
  data: CallData;
  created_at: string;
};

/** How the sample agent behaves. The real agent takes its rules from its ElevenLabs prompt. */
export type CallRules = {
  pickupMinutes: number;
  disclosure: boolean;
  handoff: boolean;
};

export type Stats = {
  aiStatus: "online";
  callsToday: number;
  ordersToday: number;
  revenue: number;
  avgOrderValue: number;
  conversionRate: number;
  avgCallDuration: string | null;
  fallbackRate: number;
};

export type ToolName =
  | "menu_search"
  | "order_create_or_update"
  | "get_eta"
  | "order_confirm"
  | "handoff_to_human";

export type ToolCall = {
  tool: ToolName;
  args: Record<string, unknown>;
  result?: unknown;
  error?: string;
};
