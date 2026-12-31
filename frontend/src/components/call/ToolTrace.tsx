import { useEffect, useRef } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import type { ConfirmResult, EtaResult, OrderResult, SearchResult } from "@/demo/tools";
import type { ToolCall } from "@/demo/types";

function outcome(call: ToolCall): string {
  if (call.error) return call.error;
  switch (call.tool) {
    case "menu_search": {
      const { matches, faqs } = call.result as SearchResult;
      if (matches.length) return `${matches.length} ${matches.length === 1 ? "item" : "items"} found`;
      return faqs.length ? "Found an answer" : "Nothing found";
    }
    case "order_create_or_update": {
      const { total, validation_errors } = call.result as OrderResult;
      return validation_errors.length ? validation_errors.join(", ") : `Order saved, ${money(total)}`;
    }
    case "get_eta":
      return `${(call.result as EtaResult).eta_minutes} minutes`;
    case "order_confirm":
      return `Order placed, ${money((call.result as ConfirmResult).total)}`;
    case "handoff_to_human":
      return "Note left for staff";
  }
}

/** The tools the agent used, newest at the bottom, each with what went in and came out. */
export function ToolTrace({ calls }: { calls: ToolCall[] }) {
  const box = useRef<HTMLOListElement>(null);
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [calls.length]);

  if (!calls.length) {
    return <p className="p-4 text-sm text-muted-foreground">Each tool the agent uses shows up here.</p>;
  }
  return (
    <ol ref={box} aria-label="Tools the agent used" className="max-h-60 space-y-1.5 overflow-y-auto p-3 lg:max-h-[22rem]">
      {calls.map((call, index) => (
        <li key={index}>
          <details className="group rounded-lg border bg-card">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden">
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
              <span className="min-w-0">
                <code className="block truncate text-xs font-semibold">{call.tool}</code>
                <span className={cn("block text-xs", call.error ? "text-destructive" : "text-muted-foreground")}>
                  {outcome(call)}
                </span>
              </span>
            </summary>
            <pre className="max-h-56 overflow-auto border-t bg-muted/40 p-3 text-[11px] leading-relaxed">
              {`in  ${JSON.stringify(call.args, null, 2)}\n\nout ${JSON.stringify(call.result ?? { error: call.error }, null, 2)}`}
            </pre>
          </details>
        </li>
      ))}
    </ol>
  );
}
