"use client";

// What the latest act on a deadline came to, said above the list (the product rule "an act that moves its row away
// takes its line with it"): "Cumprido", "Confirmar", "Contar de novo" and "Cancelar o prazo" move the deadline to
// another view, and the page read again takes the row and its own line with it. The page keeps the outcome in its own
// place, with the deadline's name, its case and the time, and "Desfazer" for a deadline said done (it opens it again),
// while the person is on the page. A list with no provider (the case's card, where the row stays) says it in the row.
import { useRouter } from "next/navigation";
import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { Button } from "../../../../ui/button.tsx";
import { closeAction } from "./actions.ts";

export interface DeadlineOutcome {
  said: string;
  /** The deadline said done, which "Desfazer" opens again. */
  undo?: string;
}

const Outcome = createContext<((outcome: DeadlineOutcome) => void) | null>(null);

/** How a deadline's act tells the page: null where no page keeps the outcome. */
export function useDeadlineOutcome(): ((outcome: DeadlineOutcome) => void) | null {
  return useContext(Outcome);
}

export function DeadlineOutcomeProvider({
  words,
  children,
}: {
  words: { undo: string; undone: string; undoing: string; failed: string };
  children: ReactNode;
}) {
  const router = useRouter();
  const [outcome, setOutcome] = useState<DeadlineOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [, start] = useTransition();
  const undo = async (deadline: string) => {
    setBusy(true);
    const result = await closeAction(deadline, "reopen", "").catch(() => ({ code: "failed" }));
    setBusy(false);
    setOutcome(result.code ? { said: words.failed, undo: deadline } : { said: words.undone });
    if (!result.code) start(() => router.refresh());
  };
  return (
    <Outcome.Provider value={setOutcome}>
      {outcome ? (
        <p
          className="bg-primary-tint text-text-primary m-0 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3 py-2 text-sm"
          role="status"
        >
          <span>{outcome.said}</span>
          {outcome.undo ? (
            <Button size="sm" variant="text" disabled={busy} onClick={() => void undo(outcome.undo ?? "")}>
              {busy ? words.undoing : words.undo}
            </Button>
          ) : null}
        </p>
      ) : null}
      {children}
    </Outcome.Provider>
  );
}
