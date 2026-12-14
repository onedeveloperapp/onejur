"use client";

// The one click that confirms a deadline brought from the previous system on that system's day (parity TB-044): what
// came of it is said where the person acted, and the list follows.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { keepPreviousAction } from "./brought-actions.ts";

export interface BroughtKeepWords {
  keep: string;
  kept: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
}

export function BroughtKeep({ deadline, words }: { deadline: string; words: BroughtKeepWords }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const keep = async () => {
    setBusy(true);
    setSaid(null);
    const answer = await keepPreviousAction(deadline).catch(() => ({ code: "failed" }));
    setBusy(false);
    if (answer.code) return setSaid(words.errors[answer.code] ?? words.failed);
    setSaid(words.kept);
    start(() => router.refresh());
  };
  return (
    <span className="flex flex-wrap items-center gap-3">
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void keep()}>
        {busy ? words.working : words.keep}
      </Button>
      {said ? (
        <span className="text-text-primary text-sm" role="status">
          {said}
        </span>
      ) : null}
    </span>
  );
}
