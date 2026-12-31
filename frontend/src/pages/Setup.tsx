import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { CallRulesForm } from "@/components/CallRulesForm";
import { Page } from "@/components/layout/DashboardLayout";
import { MenuUpload } from "@/components/MenuUpload";
import { Button } from "@/components/ui/button";
import { VoiceAgentForm } from "@/components/VoiceAgentForm";
import { useRestaurantData } from "@/hooks/use-restaurant-data";
import { cn } from "@/lib/utils";

const STEPS = [
  { title: "Menu", heading: "Load your menu", detail: "The agent sells only what's on it." },
  { title: "Call rules", heading: "Set your call rules", detail: "How the agent handles a call." },
  { title: "Voice agent", heading: "Connect a voice agent", detail: "Optional. The sample call works without one." },
];

const Setup = () => {
  const [step, setStep] = useState(0);
  const menu = useRestaurantData("menu", (api, id) => api.getMenu(id));
  const { heading, detail } = STEPS[step];

  return (
    <Page title="Setup" subtitle="Three steps to an agent that takes orders.">
      <div className="max-w-3xl space-y-6">
        <ol className="flex items-center gap-2 sm:gap-3">
          {STEPS.map(({ title }, index) => (
            <li key={title} className="flex flex-1 items-center gap-2 last:flex-none sm:gap-3">
              <button
                type="button"
                onClick={() => setStep(index)}
                aria-current={index === step ? "step" : undefined}
                className="flex items-center gap-2 rounded-full pr-1"
              >
                <span
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold transition-colors",
                    index < step && "bg-success text-success-foreground",
                    index === step && "bg-primary text-primary-foreground",
                    index > step && "bg-muted text-muted-foreground",
                  )}
                >
                  {index < step ? <Check className="h-4 w-4" /> : index + 1}
                </span>
                <span className={cn("text-sm font-medium", index !== step && "sr-only text-muted-foreground sm:not-sr-only")}>
                  {title}
                </span>
              </button>
              {index < STEPS.length - 1 && <span className={cn("h-0.5 flex-1", index < step ? "bg-success" : "bg-muted")} />}
            </li>
          ))}
        </ol>

        <section className="space-y-6 rounded-2xl border bg-card p-5 shadow-card sm:p-6">
          <div>
            <h2 className="text-xl font-semibold">{heading}</h2>
            <p className="text-sm text-muted-foreground">{detail}</p>
          </div>

          {step === 0 && (
            <>
              <MenuUpload />
              {menu.data && (
                <p className="text-sm text-muted-foreground">
                  {menu.data.length
                    ? `There are ${menu.data.length} items on the menu now. Keep them, or replace them above.`
                    : "The menu is empty."}
                </p>
              )}
            </>
          )}
          {step === 1 && <CallRulesForm />}
          {step === 2 && (
            <>
              <VoiceAgentForm />
              <p className="text-sm text-muted-foreground">
                Sending orders to a till system such as Square or Clover isn't built yet.
              </p>
            </>
          )}

          <div className="flex items-center justify-between border-t pt-5">
            <Button variant="outline" onClick={() => setStep(step - 1)} disabled={step === 0}>
              <ArrowLeft />
              Back
            </Button>
            {step < STEPS.length - 1 ? (
              <Button onClick={() => setStep(step + 1)}>
                Next
                <ArrowRight />
              </Button>
            ) : (
              <Button asChild>
                <Link to="/">
                  Try a call
                  <ArrowRight />
                </Link>
              </Button>
            )}
          </div>
        </section>
      </div>
    </Page>
  );
};

export default Setup;
