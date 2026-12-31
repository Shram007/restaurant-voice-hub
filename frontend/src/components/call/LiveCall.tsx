import { useState } from "react";
import { Link } from "react-router-dom";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { Phone, PhoneOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { log } from "@/lib/logger";
import { AGENT_ID_KEY } from "./agent-id";

/** Talks to the real ElevenLabs agent. Loaded only when someone is on the live server. */
export default function LiveCall() {
  return (
    <ConversationProvider>
      <CallButton />
    </ConversationProvider>
  );
}

function CallButton() {
  const agentId = localStorage.getItem(AGENT_ID_KEY)?.trim() ?? "";
  const [problem, setProblem] = useState("");
  const { status, isSpeaking, startSession, endSession } = useConversation({
    onError: (message: string) => {
      log.error("voice_agent_failed", { error: message });
      setProblem("The voice agent couldn't connect. Check the agent ID in Settings and the microphone permission.");
    },
  });

  if (!agentId) {
    return (
      <p className="text-sm text-muted-foreground">
        To call the agent, add your ElevenLabs agent ID in{" "}
        <Link to="/settings" className="font-semibold text-primary-text underline underline-offset-2">
          Settings
        </Link>
        .
      </p>
    );
  }

  const connected = status === "connected";
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant={connected ? "destructive" : "default"}
        disabled={status === "connecting"}
        onClick={() => {
          setProblem("");
          if (connected) return endSession();
          log.info("voice_agent_start", { agentId });
          startSession({ agentId });
        }}
      >
        {connected ? <PhoneOff /> : <Phone />}
        {connected ? "Hang up" : status === "connecting" ? "Connecting…" : "Connect agent"}
      </Button>
      <p role="status" className="text-xs text-muted-foreground">
        {connected ? (isSpeaking ? "The agent is speaking" : "The agent is listening") : "Uses your ElevenLabs plan's minutes."}
      </p>
      {problem && (
        <p role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}
