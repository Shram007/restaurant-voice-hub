import { useState } from "react";
import { Clock, Phone, TrendingUp, UserRound } from "lucide-react";
import { Transcript } from "@/components/call/Transcript";
import { CallPill } from "@/components/dashboard/Pills";
import { StatCard } from "@/components/dashboard/StatCard";
import { Page } from "@/components/layout/DashboardLayout";
import { Empty, LoadState } from "@/components/LoadState";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useRestaurantData } from "@/hooks/use-restaurant-data";
import { when } from "@/lib/format";
import type { Call, Range } from "@/services/types";

const Calls = () => {
  const [range, setRange] = useState<Range>("today");
  const [open, setOpen] = useState<Call | null>(null);
  const calls = useRestaurantData("calls", (api, id) => api.getCalls(id, range), { extra: [range], poll: true });
  const stats = useRestaurantData("stats", (api, id) => api.getStats(id), { poll: true });

  return (
    <Page title="Call Logs" subtitle="How calls went, and what was said.">
      <div className="space-y-6">
        <LoadState query={stats}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard title="Calls today" value={stats.data?.callsToday ?? 0} icon={<Phone className="h-5 w-5" />} variant="primary" />
            <StatCard title="Calls that order" value={`${stats.data?.conversionRate ?? 0}%`} icon={<TrendingUp className="h-5 w-5" />} variant="success" />
            <StatCard title="Average length" value={stats.data?.avgCallDuration ?? "Not known"} icon={<Clock className="h-5 w-5" />} />
            <StatCard title="Needed staff" value={`${stats.data?.fallbackRate ?? 0}%`} icon={<UserRound className="h-5 w-5" />} variant="warning" />
          </div>
        </LoadState>

        {!stats.error && (
          <section className="overflow-hidden rounded-2xl border bg-card shadow-card">
            <div className="flex items-center justify-between gap-3 border-b p-4 sm:px-5">
              <h2 className="font-semibold">Calls</h2>
              <div className="flex gap-2">
                {(["today", "week", "month"] as Range[]).map((value) => (
                  <Button
                    key={value}
                    size="sm"
                    variant={range === value ? "default" : "outline"}
                    aria-pressed={range === value}
                    onClick={() => setRange(value)}
                  >
                    {value === "today" ? "Today" : value === "week" ? "Week" : "Month"}
                  </Button>
                ))}
              </div>
            </div>
            <LoadState query={calls}>
              {calls.data?.length ? (
                <ul className="divide-y">
                  {calls.data.map((call) => (
                    <li key={call.id}>
                      <button
                        type="button"
                        onClick={() => setOpen(call)}
                        className="flex w-full items-center justify-between gap-4 p-4 text-left transition-colors hover:bg-muted/30 sm:px-5"
                      >
                        <span className="min-w-0">
                          <span className="block font-medium">{call.phone || "Unknown number"}</span>
                          <span className="block truncate text-sm text-muted-foreground">
                            {when(call.timestamp)}
                            {call.duration && ` · ${call.duration}`}
                            {call.transfer_reason && ` · ${call.transfer_reason}`}
                          </span>
                        </span>
                        <CallPill outcome={call.outcome} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No calls in this period.</Empty>
              )}
            </LoadState>
          </section>
        )}
      </div>

      <Dialog open={!!open} onOpenChange={(next) => !next && setOpen(null)}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle>{open.phone || "Unknown number"}</DialogTitle>
                <DialogDescription>
                  {when(open.timestamp)}
                  {open.duration && `, ${open.duration} long`}
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <CallPill outcome={open.outcome} />
                {open.transfer_reason && <span className="text-muted-foreground">{open.transfer_reason}</span>}
              </div>
              {open.data.transcript?.length ? (
                <Transcript lines={open.data.transcript} />
              ) : (
                <p className="text-sm text-muted-foreground">There's no transcript for this call.</p>
              )}
              {!!open.data.tools?.length && (
                <p className="border-t pt-3 text-xs text-muted-foreground">
                  Tools used: <code>{open.data.tools.join(", ")}</code>
                </p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </Page>
  );
};

export default Calls;
