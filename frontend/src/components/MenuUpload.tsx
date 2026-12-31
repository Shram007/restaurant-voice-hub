import { ChangeEvent, DragEvent, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useData } from "@/data-context";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useRestaurant } from "@/restaurant-context";
import sampleMenu from "../../../sample_menus/burger_menu.csv?raw";

/** Swaps the whole menu for the one in a CSV file. */
export function MenuUpload({ onDone }: { onDone?: () => void }) {
  const { api, refresh } = useData();
  const { selectedRestaurantId } = useRestaurant();
  const { toast } = useToast();
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState("");

  const upload = async (file: File | undefined) => {
    if (!file || busy) return;
    setBusy(true);
    setProblem("");
    try {
      const { message } = await api.uploadMenu(selectedRestaurantId, file);
      toast({ title: message, description: "The agent uses the new menu from its next answer." });
      refresh();
      onDone?.();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The menu couldn't be uploaded.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event: DragEvent) => {
        event.preventDefault();
        setOver(false);
        void upload(event.dataTransfer.files[0]);
      }}
      className={cn(
        "flex flex-col gap-4 rounded-2xl border border-dashed p-5 transition-colors sm:flex-row sm:items-center sm:justify-between",
        over ? "border-primary bg-primary/5" : "border-primary/30 bg-card",
      )}
    >
      <div className="flex items-start gap-4">
        <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:flex">
          <Upload className="h-5 w-5" />
        </div>
        <div>
          <p className="font-semibold">Replace the menu from a CSV</p>
          <p className="text-sm text-muted-foreground">
            Drop a file here or choose one. It needs <code>name</code> and <code>price</code> columns, and can have{" "}
            <code>category</code>.
          </p>
          {problem && (
            <p role="alert" className="mt-2 text-sm font-medium text-destructive">
              {problem}
            </p>
          )}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <input
          ref={picker}
          type="file"
          accept=".csv,text/csv"
          aria-label="Menu CSV file"
          className="sr-only"
          tabIndex={-1}
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            const file = event.target.files?.[0];
            // Cleared, so the same file can be chosen again.
            event.target.value = "";
            void upload(file);
          }}
        />
        <Button variant="outline" size="sm" disabled={busy} onClick={() => picker.current?.click()}>
          {busy ? "Uploading…" : "Choose file"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => void upload(new File([sampleMenu], "burger_menu.csv", { type: "text/csv" }))}
        >
          Use the sample burger menu
        </Button>
      </div>
    </div>
  );
}
