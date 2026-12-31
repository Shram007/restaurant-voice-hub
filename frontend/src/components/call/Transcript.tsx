import { cn } from "@/lib/utils";
import type { TranscriptLine } from "@/demo/types";

export function Transcript({ lines }: { lines: TranscriptLine[] }) {
  return (
    <ul className="space-y-2">
      {lines.map((line, index) => (
        <li key={index} className={cn("flex", line.role === "caller" && "justify-end")}>
          <p
            className={cn(
              "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed",
              line.role === "caller"
                ? "rounded-br-md bg-primary/10 text-foreground"
                : "rounded-bl-md bg-secondary text-secondary-foreground",
            )}
          >
            <span className="sr-only">{line.role === "caller" ? "Caller: " : "Agent: "}</span>
            {line.text}
          </p>
        </li>
      ))}
    </ul>
  );
}
