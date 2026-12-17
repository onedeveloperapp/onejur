"use client";

// The test court's buttons (parity TB-105): receive a filing, or take a step on a lawsuit. What came of each is said
// where the person acted, and above the lists too, with its hour: receiving a filing moves its row away when the page
// is read again, and the row with its own line is gone. The page keeps it while the person is on it, never after.
import { useRouter } from "next/navigation";
import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { Button } from "../../../../ui/button.tsx";
import { clock } from "../../../../ui/time.ts";
import { receiveAction, stepAction } from "./actions.ts";

export interface CourtWords {
  receive: string;
  received: string;
  stepDone: string;
  /** What a button says while it acts: receiving a filing, or taking a step. */
  receiving: string;
  stepping: string;
  /** "às {hour}", after the outcome said above the lists. */
  saidAt: string;
  failed: string;
  errors: Record<string, string>;
}

const Outcome = createContext<((said: string) => void) | null>(null);

/** The page's own place for the latest act's outcome, under its title, where it stays after its row left. */
export function CourtOutcomeProvider({ words, children }: { words: CourtWords; children: ReactNode }) {
  const [said, setSaid] = useState<{ said: string; at: number } | null>(null);
  return (
    <Outcome.Provider value={(next) => setSaid({ said: next, at: Date.now() })}>
      {said ? (
        <p className="bg-primary-tint text-text-primary m-0 rounded-md px-3 py-2 text-sm" role="status">
          {said.said} <span className="text-text-secondary-dark">{words.saidAt.replace("{hour}", clock(said.at))}</span>
        </p>
      ) : null}
      {children}
    </Outcome.Provider>
  );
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
  const tell = useContext(Outcome);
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
            tell?.(done);
            start(() => router.refresh());
          }}
        >
          {busy ? (act === "receive" ? words.receiving : words.stepping) : label}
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
