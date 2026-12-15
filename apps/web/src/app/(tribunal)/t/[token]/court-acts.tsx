"use client";

// The test court's buttons (parity TB-105): receive a filing, or take a step on a lawsuit. What came of each is said
// where the person acted.
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { receiveAction, stepAction } from "./actions.ts";

export interface CourtWords {
  receive: string;
  received: string;
  stepDone: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
}

// What the latest act came to, kept above the lists too: receiving a filing moves its row away when the page refreshes,
// and the row with its own line is gone, so the page says it in its own place.
let lastSaid: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The latest act's outcome, under the page's title, where it stays after its row left. */
export function CourtOutcome() {
  const said = useSyncExternalStore(
    subscribe,
    () => lastSaid,
    () => null,
  );
  return said ? (
    <p className="bg-primary-tint text-text-primary m-0 rounded-md px-3 py-2 text-sm" role="status">
      {said}
    </p>
  ) : null;
}

export function CourtButton({
  token,
  act,
  target,
  step,
  label,
  words,
}: {
  token: string;
  act: "receive" | "step";
  target: string;
  step?: string;
  label: string;
  words: CourtWords;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <span className="flex flex-col gap-1">
      <span>
        <Button
          size="sm"
          variant={act === "receive" ? "primary" : "outline"}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setSaid(null);
            const r = await (
              act === "receive" ? receiveAction(token, target) : stepAction(token, target, step ?? "")
            ).catch(() => ({ ok: false as const, code: "failed" }));
            setBusy(false);
            if (!r.ok) return setSaid(words.errors[r.code] ?? words.failed);
            const done = act === "receive" ? words.received.replace("{number}", r.text) : words.stepDone;
            setSaid(done);
            lastSaid = done;
            for (const listener of listeners) listener();
            start(() => router.refresh());
          }}
        >
          {busy ? words.working : label}
        </Button>
      </span>
      {said ? (
        <span className="text-text-primary text-sm" role="status">
          {said}
        </span>
      ) : null}
    </span>
  );
}
