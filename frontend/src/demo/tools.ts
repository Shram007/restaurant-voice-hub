// The agent's five tools, working on the demo's data. backend/services is the original, and
// shared/tool-cases.json holds both to the same behavior.
import type { DemoStore } from "./store.ts";
import type { CallLog, Faq, MenuItem, Order, OrderLine, ToolCall, ToolName } from "./types.ts";
import { keyWords, wordMatches } from "./text-match.ts";

const TAX_RATE = 0.08875;

export type OrderResult = Pick<Order, "order_id" | "status" | "subtotal" | "tax" | "total"> & {
  missing_fields: string[];
  validation_errors: string[];
};
export type SearchResult = { matches: MenuItem[]; faqs: Faq[]; notes: string };
export type EtaResult = { eta_minutes: number; ready_time_iso: string; reason: string };
export type ConfirmResult = {
  confirmed: boolean;
  order_id: string;
  total: number;
  pickup_eta_minutes: number;
  payment_link: null;
};
export type HandoffResult = { transferred: boolean; message: string };

export type OrderArgs = {
  restaurant_id: string;
  call_id: string;
  order_id?: string;
  customer_name?: string;
  phone?: string;
  notes?: string;
  fulfillment?: Order["fulfillment"];
  items?: { item_id: string; quantity: number; special_instructions?: string }[];
};

/** Works in whole cents, so the sum always adds up. */
export function orderTotals(items: Pick<OrderLine, "price" | "quantity">[]) {
  const subtotal = items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0);
  const tax = Math.floor((subtotal * Math.round(TAX_RATE * 100_000) + 50_000) / 100_000);
  return { subtotal: subtotal / 100, tax: tax / 100, total: (subtotal + tax) / 100 };
}

function missingFields(order: Order): string[] {
  return [
    ...(order.customer_name ? [] : ["customer_name"]),
    ...(order.phone ? [] : ["phone"]),
    ...(order.items.length ? [] : ["items"]),
  ];
}

export class DemoTools {
  private store: DemoStore;

  constructor(store: DemoStore) {
    this.store = store;
  }

  /** Runs a tool by name, the way the voice agent does. Errors come back as text for the agent to read. */
  run(tool: ToolName, args: Record<string, unknown>): ToolCall {
    try {
      return { tool, args, result: this.dispatch(tool, args) };
    } catch (error) {
      return { tool, args, error: error instanceof Error ? error.message : String(error) };
    }
  }

  private dispatch(tool: ToolName, args: Record<string, unknown>): unknown {
    const restaurantId = String(args.restaurant_id);
    switch (tool) {
      case "menu_search":
        return this.menuSearch(restaurantId, args.query as string | undefined, args.limit as number | undefined);
      case "order_create_or_update":
        return this.createOrUpdate(args as OrderArgs);
      case "get_eta":
        return this.eta(restaurantId);
      case "order_confirm":
        return this.confirm(restaurantId, String(args.order_id));
      case "handoff_to_human":
        return this.handoff(restaurantId, args);
    }
  }

  private menuSearch(restaurantId: string, query = "", limit = 20): SearchResult {
    const menu = this.store.state.menu[restaurantId] ?? [];
    const wanted = keyWords(query);
    if (!wanted.length) return { matches: menu.slice(0, limit), faqs: [], notes: "Listing full menu" };

    const matches = menu.filter((item) => {
      const have = keyWords(`${item.name} ${item.category}`);
      return wanted.every((w) => have.some((h) => wordMatches(w, h)));
    });
    const faqs = (this.store.state.faqs[restaurantId] ?? [])
      .map((faq) => {
        const have = keyWords(faq.question);
        return { faq, score: wanted.filter((w) => have.some((h) => wordMatches(w, h))).length };
      })
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ faq }) => faq);
    return {
      matches: matches.slice(0, limit),
      faqs,
      notes: `Found ${matches.length} items and ${faqs.length} answers for '${query}'`,
    };
  }

  private find(restaurantId: string, orderId: string): Order {
    const order = this.store.state.orders.find((o) => o.order_id === orderId && o.restaurant_id === restaurantId);
    if (!order) throw new Error("Order not found");
    return order;
  }

  private etaMinutes(restaurantId: string): number {
    const hourAgo = this.store.time().getTime() - 3_600_000;
    const busy = this.store.state.orders.filter(
      (o) => o.restaurant_id === restaurantId && o.status === "confirmed" && Date.parse(o.created_at) > hourAgo,
    ).length;
    return this.store.state.rules.pickupMinutes + Math.min(busy * 2, 30);
  }

  private createOrUpdate(args: OrderArgs): OrderResult {
    const order: Order = args.order_id
      ? this.find(args.restaurant_id, args.order_id)
      : {
          order_id: crypto.randomUUID(),
          restaurant_id: args.restaurant_id,
          call_id: args.call_id,
          status: "draft",
          fulfillment: "pickup",
          customer_name: null,
          phone: null,
          items: [],
          notes: null,
          subtotal: 0,
          tax: 0,
          total: 0,
          created_at: this.store.time().toISOString(),
        };

    const errors: string[] = [];
    if (order.status !== "draft") {
      errors.push(`This order is already ${order.status}, so it can't be changed`);
    } else {
      order.fulfillment = args.fulfillment ?? order.fulfillment;
      order.customer_name = args.customer_name ?? order.customer_name;
      order.phone = args.phone ?? order.phone;
      order.notes = args.notes ?? order.notes;

      if (args.items) {
        const menu = new Map((this.store.state.menu[args.restaurant_id] ?? []).map((item) => [item.item_id, item]));
        order.items = args.items.flatMap((line) => {
          const item = menu.get(line.item_id);
          if (!item) errors.push(`Item ${line.item_id} not found`);
          else if (!item.availability) errors.push(`${item.name} is unavailable`);
          else return [{ ...line, name: item.name, price: item.price }];
          return [];
        });
      }

      Object.assign(order, orderTotals(order.items));
      if (!args.order_id) this.store.state.orders.push(order);
      this.store.save();
    }

    return {
      order_id: order.order_id,
      status: order.status,
      subtotal: order.subtotal,
      tax: order.tax,
      total: order.total,
      missing_fields: missingFields(order),
      validation_errors: errors,
    };
  }

  private eta(restaurantId: string): EtaResult {
    const minutes = this.etaMinutes(restaurantId);
    return {
      eta_minutes: minutes,
      ready_time_iso: new Date(this.store.time().getTime() + minutes * 60_000).toISOString(),
      reason: "Based on current kitchen load",
    };
  }

  private confirm(restaurantId: string, orderId: string): ConfirmResult {
    const order = this.find(restaurantId, orderId);
    const minutes = this.etaMinutes(restaurantId);
    if (order.status === "cancelled") throw new Error("This order was cancelled");
    if (order.status === "draft") {
      const missing = missingFields(order);
      if (missing.length) throw new Error(`Missing before this order can be confirmed: ${missing.join(", ")}`);
      order.status = "confirmed";
      this.log(restaurantId, "order", {
        call_id: order.call_id ?? orderId,
        order_id: orderId,
        phone: order.phone,
        outcome: "order",
      });
    }
    return { confirmed: true, order_id: orderId, total: order.total, pickup_eta_minutes: minutes, payment_link: null };
  }

  private handoff(restaurantId: string, args: Record<string, unknown>): HandoffResult {
    this.log(restaurantId, "handoff", {
      call_id: String(args.call_id),
      order_id: (args.order_id as string) ?? null,
      reason: String(args.reason),
      summary_for_human: (args.summary_for_human as string) ?? null,
      outcome: "handoff",
    });
    return { transferred: false, message: "Handoff requested; please call the restaurant directly." };
  }

  private log(restaurantId: string, type: CallLog["type"], data: CallLog["data"]): void {
    this.store.state.calls.push({
      id: crypto.randomUUID(),
      restaurant_id: restaurantId,
      type,
      data,
      created_at: this.store.time().toISOString(),
    });
    this.store.save();
  }
}
