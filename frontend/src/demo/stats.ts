import type { CallLog, Order, Stats } from "./types.ts";
import { clock } from "./seed.ts";

const PLACED = ["confirmed", "in_progress", "ready"];

const toSeconds = (duration: string): number =>
  duration.split(":").reduce((total, part) => total * 60 + Number(part), 0);

/** The same figures as summarize() in backend/services/stats_service.py. */
export function summarize(orders: Order[], calls: CallLog[]): Stats {
  const byCall = new Map<string, CallLog[]>();
  for (const call of calls) {
    const id = call.data.call_id || call.id;
    byCall.set(id, [...(byCall.get(id) ?? []), call]);
  }
  const share = (type: CallLog["type"]) => {
    const hits = [...byCall.values()].filter((rows) => rows.some((row) => row.type === type)).length;
    return byCall.size ? Math.round((100 * hits) / byCall.size) : 0;
  };
  const durations = calls.flatMap((call) => (call.data.duration ? [toSeconds(call.data.duration)] : []));
  const placed = orders.filter((order) => PLACED.includes(order.status));
  const revenue = Math.round(placed.reduce((sum, order) => sum + order.total * 100, 0)) / 100;

  return {
    aiStatus: "online",
    callsToday: byCall.size,
    ordersToday: placed.length,
    revenue,
    avgOrderValue: placed.length ? Math.round((revenue / placed.length) * 100) / 100 : 0,
    conversionRate: share("order"),
    avgCallDuration: durations.length ? clock(durations.reduce((a, b) => a + b, 0) / durations.length) : null,
    fallbackRate: share("handoff"),
  };
}
