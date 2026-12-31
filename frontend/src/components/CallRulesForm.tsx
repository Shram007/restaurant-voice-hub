import { useId, useState } from "react";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useData } from "@/data-context";
import type { CallRules } from "@/demo/types";

/** Rules the sample call follows. Each change is saved as it's made. */
export function CallRulesForm() {
  const { demo, source } = useData();
  const id = useId();
  const [rules, setRules] = useState<CallRules>(demo.store.state.rules);

  const change = (next: Partial<CallRules>) => {
    const merged = { ...rules, ...next };
    setRules(merged);
    demo.store.state.rules = merged;
    demo.store.save();
  };

  if (source === "live") {
    return (
      <p className="text-sm text-muted-foreground">
        On the live server, the agent follows the prompt you give it in ElevenLabs, and the pickup time comes from{" "}
        <code>BASE_ETA_MINUTES</code> on the server.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <Label id={`${id}-pickup`}>
          Usual pickup time: <span className="font-bold text-primary-text">{rules.pickupMinutes} minutes</span>
        </Label>
        <Slider
          aria-labelledby={`${id}-pickup`}
          value={[rules.pickupMinutes]}
          onValueChange={([pickupMinutes]) => change({ pickupMinutes })}
          min={10}
          max={90}
          step={5}
        />
        <p className="text-xs text-muted-foreground">
          The agent adds 2 minutes for each order confirmed in the last hour, up to 30 more.
        </p>
      </div>
      {(
        [
          ["disclosure", "Say it's an AI", "Opens each call with \"You're speaking with an automated assistant.\""],
          ["handoff", "Leave notes for staff", "When a caller asks for a person, or about allergies. It doesn't transfer the call."],
        ] as const
      ).map(([rule, title, detail]) => (
        <div key={rule} className="flex items-center justify-between gap-4 rounded-xl bg-muted/50 p-4">
          <div>
            <Label htmlFor={`${id}-${rule}`} className="text-base">
              {title}
            </Label>
            <p className="text-sm text-muted-foreground">{detail}</p>
          </div>
          <Switch id={`${id}-${rule}`} checked={rules[rule]} onCheckedChange={(on) => change({ [rule]: on })} />
        </div>
      ))}
    </div>
  );
}
