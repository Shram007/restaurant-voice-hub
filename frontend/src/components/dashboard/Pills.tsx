import { type LucideIcon, MessageSquare, ShoppingBag, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/demo/types";

const base = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold";

const ORDER: Record<OrderStatus, { label: string; style: string }> = {
  draft: { label: "Draft", style: "bg-muted text-muted-foreground" },
  confirmed: { label: "Confirmed", style: "bg-primary/10 text-primary-text" },
  in_progress: { label: "In progress", style: "bg-warning/10 text-warning-text" },
  ready: { label: "Ready", style: "bg-success/10 text-success-text" },
  cancelled: { label: "Cancelled", style: "bg-destructive/10 text-destructive" },
};

export function OrderPill({ status }: { status: OrderStatus }) {
  const { label, style } = ORDER[status] ?? { label: status, style: "bg-muted text-muted-foreground" };
  return <span className={cn(base, style)}>{label}</span>;
}

const CALL: Record<string, { label: string; style: string; icon: LucideIcon }> = {
  order: { label: "Order placed", style: "bg-success/10 text-success-text", icon: ShoppingBag },
  question: { label: "Question", style: "bg-primary/10 text-primary-text", icon: MessageSquare },
  handoff: { label: "Needs staff", style: "bg-warning/10 text-warning-text", icon: UserRound },
};

export function CallPill({ outcome }: { outcome: string }) {
  const known = CALL[outcome];
  if (!known) return <span className={cn(base, "bg-muted text-muted-foreground")}>{outcome || "Unknown"}</span>;
  const Icon = known.icon;
  return (
    <span className={cn(base, known.style)}>
      <Icon className="h-3 w-3" />
      {known.label}
    </span>
  );
}
