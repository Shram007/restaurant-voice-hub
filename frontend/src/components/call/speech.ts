// The browser's own voice and speech recognition. Free, and no key needed.

export const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

export const stopSpeaking = () => {
  if (canSpeak) window.speechSynthesis.cancel();
};

/** Reads a line aloud. Always settles, because some browsers never say when they've finished. */
export function speak(text: string): Promise<void> {
  if (!canSpeak) return Promise.resolve();
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    const limit = setTimeout(resolve, 2000 + text.length * 90);
    const done = () => {
      clearTimeout(limit);
      resolve();
    };
    utterance.onend = done;
    utterance.onerror = done;
    window.speechSynthesis.speak(utterance);
  });
}

type Recognition = {
  lang: string;
  interimResults: boolean;
  start(): void;
  abort(): void;
  onresult: ((event: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionClass = new () => Recognition;

const recognitionClass = (): RecognitionClass | undefined => {
  const w = window as unknown as Record<string, RecognitionClass | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export const canListen = () => typeof window !== "undefined" && !!recognitionClass();

/** Listens for one sentence. Returns a function that stops listening. */
export function listen(handlers: { heard: (text: string) => void; failed: (why: string) => void; ended: () => void }) {
  const recognition = new (recognitionClass()!)();
  recognition.lang = "en-US";
  recognition.interimResults = false;
  recognition.onresult = (event) => handlers.heard(event.results[0][0].transcript);
  recognition.onerror = ({ error }) => {
    if (error === "aborted") return;
    handlers.failed(
      error === "not-allowed" || error === "service-not-allowed"
        ? "The microphone is blocked for this page. You can type instead."
        : error === "no-speech"
          ? "I didn't hear anything. Try again, or type it."
          : "Speech recognition didn't work in this browser. You can type instead.",
    );
  };
  recognition.onend = handlers.ended;
  recognition.start();
  return () => recognition.abort();
}
