"use client";

// The queue a person works through (the rule "a list a person works through stays still"): the cards the page drew
// when it opened stay where they are while the person decides them, a decided one keeping its outcome in place, even as
// the server reads the queue again behind them; the next ones come only when the person asks. What each decision came
// to is also said above the cards, where it outlives the card that said it (the rule "an act that moves its row away
// takes its line with it").
import { createContext, Fragment, useContext, useState, type ReactNode } from "react";
import { Button } from "../../../../ui/button.tsx";

const Queue = createContext<{ report: (line: string) => void } | null>(null);

/** The queue's status, for a card that decided its answer; null outside a queue. */
export function useQueue(): { report: (line: string) => void } | null {
  return useContext(Queue);
}

export function DecisionQueue({
  items,
  empty,
  nextOnes,
}: {
  items: { id: string; node: ReactNode }[];
  /** What the page shows when nothing waits. */
  empty: ReactNode;
  nextOnes: string;
}) {
  const [shown, setShown] = useState(items);
  const [said, setSaid] = useState<string[]>([]);
  // A queue that opened empty has nothing to keep still: what arrives is shown at once.
  if (shown.length === 0 && items.length > 0) setShown(items);
  // The queue read again holds other cards than those on the screen (one decided left it, another arrived).
  const moved = items.map((item) => item.id).join() !== shown.map((item) => item.id).join();
  const report = (line: string) => setSaid((was) => [line, ...was].slice(0, 5));
  const next = (
    <span>
      <Button variant="outline" size="sm" onClick={() => setShown(items)}>
        {nextOnes}
      </Button>
    </span>
  );
  return (
    <Queue.Provider value={{ report }}>
      <div role="status" aria-live="polite" className="flex flex-col gap-2 empty:hidden">
        {said.map((line, at) => (
          <p
            key={`${at}-${line}`}
            className={at === 0 ? "text-text-primary m-0 text-sm font-semibold" : "text-text-muted m-0 text-sm"}
          >
            {line}
          </p>
        ))}
      </div>
      {shown.length === 0 ? empty : shown.map((item) => <Fragment key={item.id}>{item.node}</Fragment>)}
      {moved && shown.length > 0 ? next : null}
    </Queue.Provider>
  );
}
