import { RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { useData } from "@/data-context";
import { useToast } from "@/hooks/use-toast";

/** Says on every page where the numbers come from. */
export function SampleDataNote() {
  const { source, demo, refresh } = useData();
  const { toast } = useToast();

  if (source === "live") {
    return (
      <div className="border-b bg-success/10 px-4 py-2 text-xs text-success-text sm:px-6 lg:px-8">
        Showing the live server.{" "}
        <Link to="/settings" className="font-semibold underline underline-offset-2">
          Change
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-4 border-b bg-warning/10 px-4 py-2 text-xs text-warning-text sm:px-6 lg:px-8">
      <p>
        <strong>Sample data.</strong> The restaurants, people and orders are made up, and your changes stay in this tab.
      </p>
      <button
        type="button"
        onClick={() => {
          demo.store.reset();
          refresh();
          toast({ title: "The sample data is back to the start" });
        }}
        className="flex shrink-0 items-center gap-1 rounded-md py-1 font-semibold hover:underline"
      >
        <RotateCcw className="h-3 w-3" />
        Reset
      </button>
    </div>
  );
}
