import type { CallData, CallType, Faq, MenuItem, MenuItemInput, Order, Stats } from "../demo/types.ts";

export type Range = "today" | "week" | "month" | "year" | "custom";
export type DateSpan = { start?: string; end?: string };

export type Call = {
  id: string;
  type: CallType;
  outcome: string;
  phone: string | null;
  duration: string | null;
  transfer_reason: string | null;
  timestamp: string;
  data: CallData;
};

/** What the screens need. The live server and the browser demo both provide it. */
export interface Api {
  getStats(restaurantId: string): Promise<Stats>;
  getOrders(restaurantId: string, range: Range, status?: string, span?: DateSpan): Promise<Order[]>;
  getCalls(restaurantId: string, range: Range): Promise<Call[]>;
  getMenu(restaurantId: string): Promise<MenuItem[]>;
  addItem(restaurantId: string, item: MenuItemInput): Promise<unknown>;
  updateItem(restaurantId: string, itemId: string, item: MenuItemInput): Promise<unknown>;
  deleteItem(restaurantId: string, itemId: string): Promise<unknown>;
  uploadMenu(restaurantId: string, file: File): Promise<{ message: string }>;
  getFaqs(restaurantId: string): Promise<Faq[]>;
  saveFaqs(restaurantId: string, faqs: Faq[]): Promise<unknown>;
}
