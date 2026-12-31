import type { Faq, MenuItem, MenuItemInput, Order, Stats } from "@/demo/types";
import type { Api, Call, DateSpan, Range } from "./types";

export const SERVER_URL: string = (import.meta.env.VITE_API_URL || "http://localhost:8001").replace(/\/+$/, "");

/** A free host can take about a minute to wake up. */
const TIMEOUT_MS = 90_000;

/** The dashboard's API, answered by the FastAPI server. */
export class LiveApi implements Api {
  constructor(private apiKey: string) {}

  private async request<T>(path: string, params: Record<string, string | undefined>, init: RequestInit = {}): Promise<T> {
    const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => !!entry[1]));
    let response: Response;
    try {
      response = await fetch(`${SERVER_URL}${path}?${query}`, {
        ...init,
        headers: {
          ...(typeof init.body === "string" && { "Content-Type": "application/json" }),
          ...(this.apiKey && { "X-API-Key": this.apiKey }),
          ...(SERVER_URL.includes("ngrok") && { "ngrok-skip-browser-warning": "true" }),
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new Error("The server isn't answering.");
    }
    if (!response.ok) {
      const detail = await response.json().then((body) => body?.detail, () => null);
      throw new Error(typeof detail === "string" ? detail : `The server answered with an error (${response.status}).`);
    }
    return response.json();
  }

  private send<T>(method: string, path: string, params: Record<string, string>, body?: unknown): Promise<T> {
    return this.request<T>(path, params, { method, ...(body !== undefined && { body: JSON.stringify(body) }) });
  }

  getStats = (restaurant_id: string) => this.request<Stats>("/stats", { restaurant_id });

  getOrders = (restaurant_id: string, range: Range, status?: string, span: DateSpan = {}) =>
    this.request<Order[]>("/orders", {
      restaurant_id,
      range,
      status: status === "all" ? undefined : status,
      start_date: span.start,
      end_date: span.end,
    });

  getCalls = (restaurant_id: string, range: Range) => this.request<Call[]>("/calls", { restaurant_id, range });

  getMenu = (restaurant_id: string) => this.request<MenuItem[]>("/menu", { restaurant_id });

  addItem = (restaurant_id: string, item: MenuItemInput) => this.send("POST", "/menu", { restaurant_id }, item);

  updateItem = (restaurant_id: string, itemId: string, item: MenuItemInput) =>
    this.send("PUT", `/menu/${encodeURIComponent(itemId)}`, { restaurant_id }, item);

  deleteItem = (restaurant_id: string, itemId: string) =>
    this.send("DELETE", `/menu/${encodeURIComponent(itemId)}`, { restaurant_id });

  uploadMenu = (restaurant_id: string, file: File) => {
    const body = new FormData();
    body.append("file", file);
    body.append("restaurant_id", restaurant_id);
    return this.request<{ message: string }>("/menu/upload", {}, { method: "POST", body });
  };

  getFaqs = (restaurant_id: string) => this.request<Faq[]>("/faqs", { restaurant_id });

  saveFaqs = (restaurant_id: string, faqs: Faq[]) =>
    this.send("PUT", "/faqs/bulk", { restaurant_id }, faqs.map(({ question, answer }) => ({ question, answer })));
}
