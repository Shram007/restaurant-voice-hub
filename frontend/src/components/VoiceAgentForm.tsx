import { useId, useState } from "react";
import { AGENT_ID_KEY } from "@/components/call/agent-id";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SERVER_URL } from "@/services/live-api";

const TOOLS = [
  ["GET", "menu_search"],
  ["POST", "order_create_or_update"],
  ["POST", "get_eta"],
  ["POST", "order_confirm"],
  ["POST", "handoff_to_human"],
];

export function VoiceAgentForm() {
  const id = useId();
  const [agentId, setAgentId] = useState(() => localStorage.getItem(AGENT_ID_KEY) ?? "");

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor={id}>ElevenLabs agent ID</Label>
        <Input
          id={id}
          value={agentId}
          placeholder="agent_…"
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
          onChange={(event) => {
            setAgentId(event.target.value);
            localStorage.setItem(AGENT_ID_KEY, event.target.value.trim());
          }}
        />
        <p className="text-xs text-muted-foreground">
          Saved in this browser as you type. It's used only on the live server, and calls use your ElevenLabs plan.
        </p>
      </div>
      <details className="rounded-xl border p-4">
        <summary className="cursor-pointer text-sm font-semibold">The five webhook tools to add to the agent</summary>
        <ul className="mt-3 space-y-1.5 text-xs">
          {TOOLS.map(([method, tool]) => (
            <li key={tool} className="break-all">
              <span className="mr-2 inline-block w-9 font-semibold text-muted-foreground">{method}</span>
              <code>
                {SERVER_URL}/tool/{tool}
              </code>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
