"use client";

// The messages for later of a conversation (parity AT-050): who left each and when it goes, with "Desmarcar" for its
// author; one that could not go out says why, with "Deixar de lado" for its author. The outcome is said in place.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { endScheduledAction } from "./actions.ts";

export interface ScheduledItem {
  id: string;
  body: string;
  /** "Sai hoje às 18:00, marcada por Bruno" or "Não saiu: ..." already in words. */
  line: string;
  failed: boolean;
  mine: boolean;
}

export function ScheduledList({
  items,
  words,
}: {
  items: ScheduledItem[];
  words: { cancel: string; dismiss: string; failed: string; title: string };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  if (items.length === 0) return null;
  const end = async (id: string) => {
    setBusy(id);
    setSaid(null);
    const done = await endScheduledAction(id).catch(() => null);
    setBusy(null);
    if (!done || !done.ok) return setSaid(words.failed);
    start(() => router.refresh());
  };
  return (
    <section aria-label={words.title} className="flex flex-col gap-2">
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {items.map((item) => (
          <li
            key={item.id}
            className={`flex flex-col gap-1 rounded-md border px-3 py-2 text-sm ${item.failed ? "border-warning bg-warning-tint" : "border-grey-100 bg-grey-25"}`}
          >
            <span className="text-text-secondary-dark text-xs">{item.line}</span>
            <span className="text-text-primary [overflow-wrap:anywhere] whitespace-pre-line">{item.body}</span>
            {item.mine ? (
              <span>
                <Button size="sm" variant="text" onClick={() => void end(item.id)} disabled={busy === item.id}>
                  {item.failed ? words.dismiss : words.cancel}
                </Button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {said ? (
        <p role="status" className="text-text-primary m-0 text-sm">
          {said}
        </p>
      ) : null}
    </section>
  );
}
