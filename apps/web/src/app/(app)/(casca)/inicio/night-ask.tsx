"use client";

// "Resumir a noite" (TR-002), beside the greeting: any person of the firm asks; what it does is behind the "i" beside
// it, never a paragraph; while OneJur writes, the button says it is in course; the text arrives by itself, under the
// greeting, when the firm's mark moves. What came of asking is said beside the button.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { InfoHint } from "../../../../ui/info-hint.tsx";
import { askNightAction } from "./night-actions.ts";

export function NightAsk({
  writing,
  again,
  words,
}: {
  writing: boolean;
  again: boolean;
  words: {
    ask: string;
    again: string;
    writing: string;
    failed: string;
    errors: Record<string, string>;
    hint: string;
    hintOpen: string;
    hintClose: string;
  };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <span className="flex flex-wrap items-center gap-2">
      {writing ? (
        <span className="text-text-secondary-dark text-sm">{words.writing}</span>
      ) : (
        <Button
          size="sm"
          variant="outline"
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
      )}
      <InfoHint text={words.hint} openLabel={words.hintOpen} closeLabel={words.hintClose} />
      {said ? (
        <span role="status" className="text-text-primary text-sm">
          {said}
        </span>
      ) : null}
    </span>
  );
}
