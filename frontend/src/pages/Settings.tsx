import { ReactNode, useState } from "react";
import { Database, Mic, SlidersHorizontal } from "lucide-react";
import { CallRulesForm } from "@/components/CallRulesForm";
import { Page } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VoiceAgentForm } from "@/components/VoiceAgentForm";
import { Source, useData } from "@/data-context";
import { cn } from "@/lib/utils";
import { LiveApi, SERVER_URL } from "@/services/live-api";
import { useRestaurant } from "@/restaurant-context";

function Card({ icon, title, detail, children }: { icon: ReactNode; title: string; detail: string; children: ReactNode }) {
  return (
    <section className="space-y-5 rounded-2xl border bg-card p-5 shadow-card sm:p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">{icon}</div>
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{detail}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

const SOURCES: [Source, string, string][] = [
  ["demo", "Sample data", "Made up, and kept in this browser tab. Works with nothing set up."],
  ["live", "Live server", "The FastAPI server and its Supabase database."],
];

const Settings = () => {
  const { source, setSource, apiKey, setApiKey } = useData();
  const { selectedRestaurantId } = useRestaurant();
  const [check, setCheck] = useState<{ ok: boolean; text: string } | "checking" | null>(null);

  const checkServer = async () => {
    setCheck("checking");
    try {
      await new LiveApi(apiKey).getStats(selectedRestaurantId);
      setCheck({ ok: true, text: "The server and its database are up." });
    } catch (error) {
      setCheck({ ok: false, text: error instanceof Error ? error.message : "The server isn't answering." });
    }
  };

  return (
    <Page title="Settings" subtitle="Where the data comes from, and how the agent behaves.">
      <div className="max-w-2xl space-y-6">
        <Card icon={<Database className="h-5 w-5" />} title="Data" detail="What this dashboard shows">
          <div role="radiogroup" aria-label="Data source" className="grid gap-3 sm:grid-cols-2">
            {SOURCES.map(([value, title, detail]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={source === value}
                onClick={() => setSource(value)}
                className={cn(
                  "rounded-xl border-2 p-4 text-left transition-colors hover:border-primary/50",
                  source === value ? "border-primary bg-primary/5" : "border-border",
                )}
              >
                <span className="block font-semibold">{title}</span>
                <span className="block text-sm text-muted-foreground">{detail}</span>
              </button>
            ))}
          </div>
          <div className="space-y-3 rounded-xl bg-muted/50 p-4">
            <p className="break-all text-sm">
              Server: <code className="text-xs">{SERVER_URL}</code>
            </p>
            <div className="space-y-2">
              <Label htmlFor="api-key">Server access key, if it has one</Label>
              <Input
                id="api-key"
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value.trim())}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" size="sm" onClick={checkServer} disabled={check === "checking"}>
                {check === "checking" ? "Checking…" : "Check the server"}
              </Button>
              <p role="status" className={cn("text-sm", check && check !== "checking" && !check.ok && "text-destructive")}>
                {check === "checking" ? "This can take a minute if it's asleep." : check?.text}
              </p>
            </div>
          </div>
        </Card>
        <Card icon={<SlidersHorizontal className="h-5 w-5" />} title="Call rules" detail="How the agent handles a call">
          <CallRulesForm />
        </Card>
        <Card icon={<Mic className="h-5 w-5" />} title="Voice agent" detail="Your own ElevenLabs agent">
          <VoiceAgentForm />
        </Card>
      </div>
    </Page>
  );
};

export default Settings;
