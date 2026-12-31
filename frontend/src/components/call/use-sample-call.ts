import { useCallback, useEffect, useRef, useState } from "react";
import { useData } from "@/data-context";
import { SampleAgent, sampleLines, type Turn } from "@/demo/agent";
import type { OrderResult } from "@/demo/tools";
import type { Restaurant, ToolCall, TranscriptLine } from "@/demo/types";
import { speak, stopSpeaking } from "./speech";

export type CallStep = { line: TranscriptLine; tools: ToolCall[] };
export type CallPhase = "idle" | "live" | "ended";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs one sample call: the agent, the transcript, the tools it used, and the call log at the end. */
export function useSampleCall(restaurant: Restaurant, aloud: boolean) {
  const { demo, refresh } = useData();
  const [phase, setPhase] = useState<CallPhase>("idle");
  const [playing, setPlaying] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [steps, setSteps] = useState<CallStep[]>([]);

  // One run per call. A hang-up or a new call makes every step still waiting in the old one stop.
  const run = useRef(0);
  const agent = useRef<SampleAgent | null>(null);
  const startedAt = useRef(0);
  const log = useRef<CallStep[]>([]);
  const readAloud = useRef(aloud);
  readAloud.current = aloud;

  const add = useCallback((step: CallStep) => {
    log.current = [...log.current, step];
    setSteps(log.current);
  }, []);

  const finish = useCallback(() => {
    if (!agent.current) return;
    const { callId } = agent.current;
    agent.current = null;
    run.current += 1;
    demo.api.finishCall(restaurant.id, {
      callId,
      seconds: Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)),
      transcript: log.current.map((step) => step.line),
      tools: log.current.flatMap((step) => step.tools),
      phone: null,
    });
    setPhase("ended");
    setPlaying(false);
    setThinking(false);
    refresh();
  }, [demo, refresh, restaurant.id]);

  const agentSays = useCallback(
    async (turn: Turn) => {
      add({ line: { role: "agent", text: turn.say }, tools: turn.tools });
      if (turn.tools.length) refresh();
      if (turn.ended) finish();
      if (readAloud.current) await speak(turn.say);
    },
    [add, finish, refresh],
  );

  const begin = useCallback(() => {
    stopSpeaking();
    run.current += 1;
    log.current = [];
    setSteps([]);
    agent.current = new SampleAgent(demo.tools, restaurant, { ...demo.store.state.rules }, crypto.randomUUID());
    startedAt.current = Date.now();
    setPhase("live");
    return { id: run.current, greeting: agentSays(agent.current.greet()) };
  }, [agentSays, demo, restaurant]);

  const say = useCallback(
    async (text: string) => {
      if (!agent.current || !text.trim()) return;
      const id = run.current;
      stopSpeaking();
      add({ line: { role: "caller", text: text.trim() }, tools: [] });
      setThinking(true);
      await pause(450);
      if (id !== run.current || !agent.current) return;
      setThinking(false);
      await agentSays(agent.current.hear(text));
    },
    [add, agentSays],
  );

  const play = useCallback(async () => {
    const lines = sampleLines(demo.store.state.menu[restaurant.id] ?? []);
    const { id, greeting } = begin();
    setPlaying(true);
    await greeting;
    for (const line of lines) {
      await pause(readAloud.current ? 300 : 1300);
      if (id !== run.current) return;
      await say(line);
      if (id !== run.current) return;
    }
    finish();
  }, [begin, demo, finish, restaurant.id, say]);

  const hangUp = useCallback(() => {
    stopSpeaking();
    finish();
  }, [finish]);

  // Leaving the page, or switching restaurants, hangs up.
  useEffect(() => {
    setPhase("idle");
    setSteps([]);
    return () => {
      stopSpeaking();
      if (agent.current) finish();
    };
  }, [finish]);

  const order = steps
    .flatMap((step) => step.tools)
    .filter((call) => call.tool === "order_create_or_update" && call.result)
    .map((call) => call.result as OrderResult)
    .at(-1);
  const placed = steps.some((step) => step.tools.some((call) => call.tool === "order_confirm" && call.result));

  return { phase, playing, thinking, steps, order, placed, answer: () => void begin(), play: () => void play(), say, hangUp };
}
