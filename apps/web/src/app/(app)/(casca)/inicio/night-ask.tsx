"use client";

// "Resumir a noite" (TR-002): any person of the firm asks; while OneJur writes, the button says it is in course; the
// text arrives by itself when the firm's mark moves. What came of asking is said beside the button.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { askNightAction } from "./night-actions.ts";

export function NightAsk({
  writing,
  again,
  words,
}: {
  writing: boolean;
  again: boolean;
  words: { ask: string; again: string; writing: string; failed: string; errors: Record<string, string> };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  if (writing) return <span className="text-text-secondary-dark text-sm">{words.writing}</span>;
  return (
    <span className="flex flex-wrap items-center gap-3">
      <Button
        size="sm"
        variant={again ? "text" : "outline"}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setSaid(null);
          const result = await askNightAction().catch(() => ({ code: "failed", outcome: null }));
          setBusy(false);
          if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
          start(() => router.refresh());
        }}
      >
        {busy ? words.writing : again ? words.again : words.ask}
      </Button>
      {said ? (
        <span role="status" className="text-text-primary text-sm">
          {said}
        </span>
      ) : null}
    </span>
  );
}
