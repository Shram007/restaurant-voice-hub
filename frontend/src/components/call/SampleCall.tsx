import { FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Mic, Phone, PhoneOff, Play, Send, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { restaurants } from "@/demo/seed";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { useRestaurant } from "@/restaurant-context";
import { canListen, canSpeak, listen, stopSpeaking } from "./speech";
import { ToolTrace } from "./ToolTrace";
import { Transcript } from "./Transcript";
import { useSampleCall } from "./use-sample-call";

export function SampleCall() {
  const { selectedRestaurantId } = useRestaurant();
  const restaurant = restaurants.find((r) => r.id === selectedRestaurantId) ?? restaurants[0];
  const [aloud, setAloud] = useState(false);
  const call = useSampleCall(restaurant, aloud);

  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [micProblem, setMicProblem] = useState("");
  const stopListening = useRef<(() => void) | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [call.steps.length, call.thinking]);

  useEffect(() => () => stopListening.current?.(), []);
  useEffect(() => {
    if (call.phase !== "live") stopListening.current?.();
  }, [call.phase]);

  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    void call.say(text);
    setText("");
  };

  const toggleMic = () => {
    if (listening) return stopListening.current?.();
    stopSpeaking();
    setMicProblem("");
    setListening(true);
    stopListening.current = listen({
      heard: (heard) => void call.say(heard),
      failed: setMicProblem,
      ended: () => setListening(false),
    });
  };

  const answer = () => {
    call.answer();
    // The box appears with the call.
    setTimeout(() => input.current?.focus({ preventScroll: true }), 50);
  };

  const live = call.phase === "live";
  const tools = call.steps.flatMap((step) => step.tools);

  return (
    <section aria-label="Sample call" className="overflow-hidden rounded-2xl border bg-card shadow-card">
      <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4 lg:flex-1">
          <div
            className={cn(
              "flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl transition-colors",
              live ? "bg-success text-success-foreground" : "bg-primary/10 text-primary",
            )}
          >
            {live ? <Phone className="h-6 w-6" /> : <Mic className="h-7 w-7" />}
          </div>
          <div>
            <h2 className="text-lg font-semibold">{live ? `On a call with ${restaurant.name}` : `Call ${restaurant.name}`}</h2>
            <p className="max-w-xl text-sm text-muted-foreground">
              A rule-based stand-in for the voice agent, using the same five tools. There's no AI model and no phone line here.
            </p>
          </div>
          {canSpeak && (
            <Button
              variant="ghost"
              size="icon"
              className="-mr-2 ml-auto h-11 w-11 shrink-0 self-start lg:mr-0 lg:self-center"
              aria-pressed={aloud}
              aria-label="Read the agent's lines aloud"
              title={aloud ? "Reading aloud" : "Read aloud"}
              onClick={() => {
                if (aloud) stopSpeaking();
                setAloud(!aloud);
              }}
            >
              {aloud ? <Volume2 className="text-primary" /> : <VolumeX />}
            </Button>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 max-sm:[&>button]:flex-1">
          {live ? (
            <Button variant="destructive" onClick={call.hangUp}>
              <PhoneOff />
              Hang up
            </Button>
          ) : (
            <>
              <Button onClick={call.play}>
                <Play />
                Play a sample call
              </Button>
              <Button variant="outline" onClick={answer}>
                <Phone />
                Be the caller
              </Button>
            </>
          )}
        </div>
      </div>

      {call.phase !== "idle" && (
        <div className="grid border-t lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col">
            <div ref={scroller} aria-live="polite" className="h-72 overflow-y-auto p-4 lg:h-80">
              <Transcript lines={call.steps.map((step) => step.line)} />
              {call.thinking && <p className="mt-2 text-sm text-muted-foreground">…</p>}
            </div>

            {live && !call.playing && (
              <form onSubmit={send} className="border-t p-3">
                <div className="flex gap-2">
                  <Input
                    ref={input}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    aria-label="What you say to the agent"
                    placeholder={listening ? "Listening…" : "Try: what do you have?"}
                    autoComplete="off"
                    className="h-11 rounded-xl"
                  />
                  {canListen() && (
                    <Button
                      type="button"
                      size="icon"
                      variant={listening ? "destructive" : "outline"}
                      className="h-11 w-11 shrink-0"
                      aria-label={listening ? "Stop listening" : "Speak instead of typing"}
                      onClick={toggleMic}
                    >
                      <Mic />
                    </Button>
                  )}
                  <Button type="submit" size="icon" className="h-11 w-11 shrink-0" aria-label="Send">
                    <Send />
                  </Button>
                </div>
                {micProblem ? (
                  <p role="alert" className="mt-2 text-xs text-destructive">
                    {micProblem}
                  </p>
                ) : (
                  canListen() && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Your browser turns speech into text, and some browsers send the audio to their maker to do it.
                    </p>
                  )
                )}
              </form>
            )}
            {live && call.playing && (
              <p className="border-t p-4 text-sm text-muted-foreground">Playing a scripted caller. Hang up to stop it.</p>
            )}
            {call.phase === "ended" && (
              <p className="border-t p-4 text-sm">
                <strong>Call ended.</strong>{" "}
                {call.placed && call.order ? (
                  <>
                    The {money(call.order.total)} order is in{" "}
                    <Link to="/orders" className="font-semibold text-primary-text underline underline-offset-2">
                      Orders
                    </Link>
                    , and the transcript is in{" "}
                    <Link to="/calls" className="font-semibold text-primary-text underline underline-offset-2">
                      Call Logs
                    </Link>
                    .
                  </>
                ) : (
                  <>
                    No order was placed. The transcript is in{" "}
                    <Link to="/calls" className="font-semibold text-primary-text underline underline-offset-2">
                      Call Logs
                    </Link>
                    .
                  </>
                )}
              </p>
            )}
          </div>
          <div className="border-t bg-muted/30 lg:border-l lg:border-t-0">
            <h3 className="px-4 pt-3 text-sm font-semibold">What the agent did</h3>
            <ToolTrace calls={tools} />
          </div>
        </div>
      )}
    </section>
  );
}
