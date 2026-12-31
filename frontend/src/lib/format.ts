import { format, isToday } from "date-fns";

export const money = (amount: number | null | undefined) =>
  Number(amount ?? 0).toLocaleString("en-US", { style: "currency", currency: "USD" });

export function when(iso: string): string {
  const date = new Date(iso);
  if (isNaN(date.getTime())) return "Unknown time";
  return format(date, isToday(date) ? "h:mm a" : "MMM d, h:mm a");
}

/** The end of a long id is enough to tell orders apart on screen. */
export const shortId = (id: string) => (id.length > 12 ? `…${id.slice(-6)}` : id);

export const itemList = (items: { quantity: number; name: string; special_instructions?: string | null }[]) =>
  items.map((i) => `${i.quantity}× ${i.name}${i.special_instructions ? ` (${i.special_instructions})` : ""}`).join(", ");
