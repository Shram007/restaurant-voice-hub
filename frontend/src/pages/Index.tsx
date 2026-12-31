import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, DollarSign, Mic, Phone, ShoppingBag, TrendingUp } from "lucide-react";
import { SampleCall } from "@/components/call/SampleCall";
import { OrderPill } from "@/components/dashboard/Pills";
import { StatCard } from "@/components/dashboard/StatCard";
import { Page } from "@/components/layout/DashboardLayout";
import { Empty, LoadState } from "@/components/LoadState";
import { Button } from "@/components/ui/button";
import { useData } from "@/data-context";
import { useRestaurantData } from "@/hooks/use-restaurant-data";
import { itemList, money, when } from "@/lib/format";

const LiveCall = lazy(() => import("@/components/call/LiveCall"));

const Index = () => {
  const { source } = useData();
  const stats = useRestaurantData("stats", (api, id) => api.getStats(id), { poll: true });
  const orders = useRestaurantData("orders-today", (api, id) => api.getOrders(id, "today"), { poll: true });

  return (
    <Page title="Overview" subtitle="What your voice assistant has done today.">
      <div className="space-y-6">
        {source === "demo" ? (
          <SampleCall />
        ) : (
          <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-card sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Mic className="h-7 w-7" />
              </div>
              <div>
                <h2 className="text-lg font-semibold">AI Voice Assistant</h2>
                <p className="text-sm text-muted-foreground">
                  {stats.data ? "The server and its database are up." : stats.error ? "Offline" : "Checking the server…"}
                </p>
              </div>
            </div>
            <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
              <LiveCall />
            </Suspense>
          </section>
        )}

        <LoadState query={stats}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard title="Calls today" value={stats.data?.callsToday ?? 0} icon={<Phone className="h-5 w-5" />} variant="primary" />
            <StatCard title="Orders placed" value={stats.data?.ordersToday ?? 0} icon={<ShoppingBag className="h-5 w-5" />} variant="success" />
            <StatCard title="Revenue today" value={money(stats.data?.revenue)} icon={<DollarSign className="h-5 w-5" />} />
            <StatCard title="Calls that order" value={`${stats.data?.conversionRate ?? 0}%`} icon={<TrendingUp className="h-5 w-5" />} />
          </div>
        </LoadState>

        {!stats.error && (
          <section className="rounded-2xl border bg-card shadow-card">
            <div className="flex items-center justify-between border-b p-4 sm:px-5">
              <h2 className="font-semibold">Today's orders</h2>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/orders">
                  View all
                  <ArrowRight />
                </Link>
              </Button>
            </div>
            <LoadState query={orders}>
              {orders.data?.length ? (
                <ul className="divide-y">
                  {orders.data.slice(0, 4).map((order) => (
                    <li key={order.order_id} className="flex items-center justify-between gap-4 p-4 sm:px-5">
                      <div className="min-w-0">
                        <p className="font-medium">{order.customer_name || "No name yet"}</p>
                        <p className="truncate text-sm text-muted-foreground">{itemList(order.items) || "Nothing yet"}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
                        <div className="text-right">
                          <p className="font-semibold tabular-nums">{money(order.total)}</p>
                          <p className="hidden text-xs text-muted-foreground sm:block">{when(order.created_at)}</p>
                        </div>
                        <OrderPill status={order.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No orders yet today.</Empty>
              )}
            </LoadState>
          </section>
        )}
      </div>
    </Page>
  );
};

export default Index;
