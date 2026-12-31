import type { CallLog, CallRules, Faq, MenuItem, Order } from "./types.ts";
import { restaurants, seedFaqs, seedHistory, seedMenu } from "./seed.ts";

export type DemoState = {
  version: number;
  menu: Record<string, MenuItem[]>;
  faqs: Record<string, Faq[]>;
  orders: Order[];
  calls: CallLog[];
  rules: CallRules;
};

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

const KEY = "voiceorder_demo";
const VERSION = 1;

export const defaultRules: CallRules = { pickupMinutes: 30, disclosure: true, handoff: true };

function freshState(now: Date): DemoState {
  const history = restaurants.map((r) => seedHistory(r.id, now));
  return {
    version: VERSION,
    menu: Object.fromEntries(restaurants.map((r) => [r.id, seedMenu(r.id)])),
    faqs: Object.fromEntries(restaurants.map((r) => [r.id, seedFaqs()])),
    orders: history.flatMap((h) => h.orders),
    calls: history.flatMap((h) => h.calls),
    rules: { ...defaultRules },
  };
}

/** The demo's data. It lives in the visitor's tab and goes when the tab closes. */
export class DemoStore {
  state: DemoState;
  private storage: Storage | null;
  private now: () => Date;

  constructor(storage: Storage | null = null, now: () => Date = () => new Date()) {
    this.storage = storage;
    this.now = now;
    this.state = this.load() ?? freshState(now());
  }

  private load(): DemoState | null {
    try {
      const saved = JSON.parse(this.storage?.getItem(KEY) ?? "null") as DemoState | null;
      return saved?.version === VERSION ? saved : null;
    } catch {
      return null;
    }
  }

  /** Call after changing state. */
  save(): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.state));
    } catch {
      // Storage is full or blocked. The demo still works, but a reload starts it over.
    }
  }

  reset(): void {
    this.state = freshState(this.now());
    this.save();
  }

  time(): Date {
    return this.now();
  }
}
