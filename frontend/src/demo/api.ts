import type { Api, Call, DateSpan, Range } from "../services/types.ts";
import type { CallLog, MenuItem, MenuItemInput, ToolCall, TranscriptLine } from "./types.ts";
import type { DemoStore } from "./store.ts";
import { readMenuCsv } from "./csv.ts";
import { clock } from "./seed.ts";
import { summarize } from "./stats.ts";

const DAYS: Partial<Record<Range, number>> = { week: 7, month: 30, year: 365 };

/** The dashboard's API, answered from the demo's data in the browser. */
export class DemoApi implements Api {
  private store: DemoStore;

  constructor(store: DemoStore) {
    this.store = store;
  }

  private within<T extends { created_at: string }>(rows: T[], range: Range, span: DateSpan = {}): T[] {
    const now = this.store.time();
    const days = DAYS[range];
    let start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let end = Infinity;
    if (range === "custom" && span.start) {
      start = Date.parse(span.start);
      end = span.end ? Date.parse(span.end) : Infinity;
    } else if (days) start = now.getTime() - days * 86_400_000;
    return rows
      .filter((row) => Date.parse(row.created_at) >= start && Date.parse(row.created_at) <= end)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }

  private orders = (restaurantId: string) => this.store.state.orders.filter((o) => o.restaurant_id === restaurantId);
  private calls = (restaurantId: string) => this.store.state.calls.filter((c) => c.restaurant_id === restaurantId);

  async getStats(restaurantId: string) {
    return summarize(this.within(this.orders(restaurantId), "today"), this.within(this.calls(restaurantId), "today"));
  }

  async getOrders(restaurantId: string, range: Range, status = "all", span?: DateSpan) {
    return structuredClone(this.within(this.orders(restaurantId), range, span)).filter(
      (order) => status === "all" || order.status === status,
    );
  }

  async getCalls(restaurantId: string, range: Range): Promise<Call[]> {
    return this.within(this.calls(restaurantId), range).map((call) => ({
      id: call.id,
      type: call.type,
      outcome: call.data.outcome ?? call.type,
      phone: call.data.phone ?? null,
      duration: call.data.duration ?? null,
      transfer_reason: call.data.reason ?? null,
      timestamp: call.created_at,
      data: structuredClone(call.data),
    }));
  }

  async getMenu(restaurantId: string) {
    return structuredClone(this.store.state.menu[restaurantId] ?? []);
  }

  private menu(restaurantId: string): MenuItem[] {
    return (this.store.state.menu[restaurantId] ??= []);
  }

  async addItem(restaurantId: string, item: MenuItemInput) {
    this.menu(restaurantId).push({ item_id: crypto.randomUUID(), modifiers: [], ...item });
    this.store.save();
  }

  async updateItem(restaurantId: string, itemId: string, item: MenuItemInput) {
    const found = this.menu(restaurantId).find((i) => i.item_id === itemId);
    if (!found) throw new Error("Item not found");
    Object.assign(found, item);
    this.store.save();
  }

  async deleteItem(restaurantId: string, itemId: string) {
    this.store.state.menu[restaurantId] = this.menu(restaurantId).filter((i) => i.item_id !== itemId);
    this.store.save();
  }

  async uploadMenu(restaurantId: string, file: File) {
    const items = readMenuCsv(await file.text());
    this.store.state.menu[restaurantId] = items.map((item) => ({
      item_id: crypto.randomUUID(),
      modifiers: [],
      ...item,
    }));
    this.store.save();
    return { message: `Uploaded ${items.length} items` };
  }

  async getFaqs(restaurantId: string) {
    return structuredClone(this.store.state.faqs[restaurantId] ?? []);
  }

  async saveFaqs(restaurantId: string, faqs: { question: string; answer: string }[]) {
    this.store.state.faqs[restaurantId] = faqs
      .filter((faq) => faq.question.trim() && faq.answer.trim())
      .map((faq) => ({ id: crypto.randomUUID(), question: faq.question.trim(), answer: faq.answer.trim() }));
    this.store.save();
  }

  /** Writes the finished sample call to the call log, adding to the entry a tool may already have made. */
  finishCall(
    restaurantId: string,
    call: { callId: string; seconds: number; transcript: TranscriptLine[]; tools: ToolCall[]; phone: string | null },
  ): void {
    let log = this.calls(restaurantId).find((c) => c.data.call_id === call.callId);
    if (!log) {
      log = {
        id: call.callId,
        restaurant_id: restaurantId,
        type: "question",
        data: { call_id: call.callId, outcome: "question" },
        created_at: this.store.time().toISOString(),
      } satisfies CallLog;
      this.store.state.calls.push(log);
    }
    log.data = {
      ...log.data,
      phone: log.data.phone ?? call.phone,
      duration: clock(call.seconds),
      transcript: call.transcript,
      tools: [...new Set(call.tools.map((t) => t.tool))],
    };
    this.store.save();
  }
}
