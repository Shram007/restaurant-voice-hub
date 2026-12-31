import { useState } from "react";
import { endOfDay, format } from "date-fns";
import { Calendar, DollarSign, Search, ShoppingBag, TrendingUp } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { OrderPill } from "@/components/dashboard/Pills";
import { StatCard } from "@/components/dashboard/StatCard";
import { Page } from "@/components/layout/DashboardLayout";
import { Empty, LoadState } from "@/components/LoadState";
import { Button } from "@/components/ui/button";
import { Calendar as DatePicker } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRestaurantData } from "@/hooks/use-restaurant-data";
import { itemList, money, shortId, when } from "@/lib/format";
import type { Range } from "@/services/types";

const RANGES: [Range, string][] = [
  ["today", "Today"],
  ["week", "This week"],
  ["month", "This month"],
  ["year", "This year"],
];

const Orders = () => {
  const [range, setRange] = useState<Range>("today");
  const [status, setStatus] = useState("all");
  const [dates, setDates] = useState<DateRange | undefined>();
  const [search, setSearch] = useState("");

  const span =
    range === "custom" && dates?.from
      ? { start: dates.from.toISOString(), end: endOfDay(dates.to ?? dates.from).toISOString() }
      : undefined;
  const orders = useRestaurantData("orders", (api, id) => api.getOrders(id, range, status, span), {
    extra: [range, status, span],
    poll: true,
  });

  const wanted = search.trim().toLowerCase();
  const shown = (orders.data ?? []).filter((order) =>
    [order.customer_name, order.phone, order.order_id, itemList(order.items)].some((text) =>
      (text ?? "").toLowerCase().includes(wanted),
    ),
  );
  const placed = shown.filter((order) => order.status !== "draft" && order.status !== "cancelled");
  const revenue = placed.reduce((sum, order) => sum + Number(order.total), 0);

  const datesLabel = dates?.from
    ? `${format(dates.from, "MMM d")} to ${format(dates.to ?? dates.from, "MMM d")}`
    : "Pick dates";

  return (
    <Page title="Orders" subtitle="Every order placed through your voice assistant.">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="flex flex-wrap gap-2">
            {RANGES.map(([value, label]) => (
              <Button
                key={value}
                variant={range === value ? "default" : "outline"}
                size="sm"
                aria-pressed={range === value}
                onClick={() => setRange(value)}
              >
                {label}
              </Button>
            ))}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant={range === "custom" ? "default" : "outline"} size="sm">
                  <Calendar />
                  {datesLabel}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end">
                <DatePicker
                  mode="range"
                  selected={dates}
                  disabled={{ after: new Date() }}
                  onSelect={(next) => {
                    setDates(next);
                    setRange(next?.from ? "custom" : "today");
                  }}
                />
              </PopoverContent>
            </Popover>
          </div>
          <div className="flex flex-1 flex-col gap-3 sm:flex-row xl:justify-end">
            <div className="relative flex-1 xl:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label="Search orders"
                placeholder="Search name, phone or item"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger aria-label="Order status" className="sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="confirmed">Confirmed</SelectItem>
                <SelectItem value="in_progress">In progress</SelectItem>
                <SelectItem value="ready">Ready</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <LoadState query={orders}>
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <StatCard title="Orders placed" value={placed.length} icon={<ShoppingBag className="h-5 w-5" />} variant="success" />
              <StatCard title="Revenue" value={money(revenue)} icon={<DollarSign className="h-5 w-5" />} />
              <StatCard
                title="Average order"
                value={money(placed.length ? revenue / placed.length : 0)}
                icon={<TrendingUp className="h-5 w-5" />}
              />
              <StatCard
                title="Commission"
                value={money(revenue * 0.1)}
                subtitle="Platform, 10% est."
                icon={<DollarSign className="h-5 w-5" />}
                variant="warning"
              />
            </div>

            <div className="overflow-hidden rounded-2xl border bg-card shadow-card">
              {!shown.length ? (
                <Empty>No orders match.</Empty>
              ) : (
                <>
                  <ul className="divide-y md:hidden">
                    {shown.map((order) => (
                      <li key={order.order_id} className="space-y-1.5 p-4">
                        <div className="flex items-center justify-between gap-3">
                          <p className="font-medium">{order.customer_name || "No name yet"}</p>
                          <p className="font-semibold tabular-nums">{money(order.total)}</p>
                        </div>
                        <p className="text-sm text-muted-foreground">{itemList(order.items) || "Nothing yet"}</p>
                        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                          <span>
                            {when(order.created_at)}
                            {order.phone && ` · ${order.phone}`}
                          </span>
                          <OrderPill status={order.status} />
                        </div>
                      </li>
                    ))}
                  </ul>
                  <table className="hidden w-full text-sm md:table">
                    <thead className="border-b bg-muted/50 text-left">
                      <tr className="[&>th]:px-4 [&>th]:py-3 [&>th]:font-semibold lg:[&>th]:px-5">
                        <th>Order</th>
                        <th>Customer</th>
                        <th>Items</th>
                        <th className="text-right">Total</th>
                        <th>Status</th>
                        <th className="text-right">Placed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {shown.map((order) => (
                        <tr key={order.order_id} className="align-top transition-colors hover:bg-muted/30 [&>td]:px-4 [&>td]:py-3.5 lg:[&>td]:px-5">
                          <td className="whitespace-nowrap font-mono text-xs leading-5" title={order.order_id}>
                            {shortId(order.order_id)}
                          </td>
                          <td>
                            <p className="font-medium">{order.customer_name || "No name yet"}</p>
                            <p className="whitespace-nowrap text-xs text-muted-foreground">{order.phone || "No phone yet"}</p>
                          </td>
                          <td className="text-muted-foreground">{itemList(order.items) || "Nothing yet"}</td>
                          <td className="text-right font-semibold tabular-nums">{money(order.total)}</td>
                          <td>
                            <OrderPill status={order.status} />
                          </td>
                          <td className="whitespace-nowrap text-right text-muted-foreground">{when(order.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          </div>
        </LoadState>
      </div>
    </Page>
  );
};

export default Orders;
