import { ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useData } from "@/data-context";

type Query = { isPending: boolean; error: Error | null; refetch: () => unknown };

/** Shows loading and errors in words. A server that can't be reached never looks like an empty restaurant. */
export function LoadState({ query, children }: { query: Query; children: ReactNode }) {
  const { source, setSource } = useData();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!query.isPending) return setSlow(false);
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, [query.isPending]);

  if (query.error) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 p-8 text-center">
        <p className="font-semibold">{query.error.message}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button size="sm" onClick={() => query.refetch()}>
            Try again
          </Button>
          {source === "live" && (
            <Button size="sm" variant="outline" onClick={() => setSource("demo")}>
              Use sample data
            </Button>
          )}
        </div>
      </div>
    );
  }
  if (query.isPending) {
    return (
      <p role="status" className="p-8 text-center text-sm text-muted-foreground">
        {slow ? "Waking the server up. This can take a minute." : "Loading…"}
      </p>
    );
  }
  return <>{children}</>;
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="p-8 text-center text-sm text-muted-foreground">{children}</p>
);
