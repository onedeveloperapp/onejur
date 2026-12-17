"use client";

// "Ler de novo" of the fee terms read from the firm's contract (FI-042): who decides asks OneJur to read the contract
// again, in the queue; the line beside it then says the reading is under way, by the screen's live marks. A button of
// its own type, never a submit, so it sits inside another form (the setup's step) without sending it; a refusal (the
// day's readings spent, no contract) is said beside it.
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";

export interface ReadAgainWords {
  label: string;
  asking: string;
  failed: string;
  errors: Record<string, string>;
}

export function ReadAgain({ act, words }: { act: () => Promise<{ code: string | null }>; words: ReadAgainWords }) {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<string | null>(null);
  const ask = () =>
    start(async () => {
      const outcome = await act().catch(() => ({ code: "failed" }));
      setSaid(outcome.code ? (words.errors[outcome.code] ?? words.failed) : null);
    });
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm" disabled={pending} onClick={ask}>
        {pending ? words.asking : words.label}
      </Button>
      {said ? (
        <span role="status" className="text-text-secondary-dark text-sm">
          {said}
        </span>
      ) : null}
    </span>
  );
}
