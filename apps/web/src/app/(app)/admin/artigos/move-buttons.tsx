"use client";

// One place up or down for a category or a help article (parity SP-028): the console reads again once it moved, and a
// refusal is said beside the buttons. The arrows are drawn on the server.
import { useState, useTransition, type ReactNode } from "react";
import { IconButton } from "../../../../ui/icon-button.tsx";

export function MoveButtons({
  first,
  last,
  icons,
  words,
  run,
}: {
  first: boolean;
  last: boolean;
  icons: { up: ReactNode; down: ReactNode };
  words: { up: string; down: string; failed: string; errors: Record<string, string> };
  run: (step: -1 | 1) => Promise<{ code: string | null }>;
}) {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<string | null>(null);
  const move = (step: -1 | 1) =>
    start(async () => {
      setSaid(null);
      const { code } = await run(step).catch(() => ({ code: "failed" }));
      if (code) setSaid(words.errors[code] ?? words.failed);
    });
  return (
    <span className="flex items-center gap-1.5">
      <IconButton
        label={words.up}
        disabled={first || pending}
        onClick={() => move(-1)}
        className="size-9 disabled:opacity-40"
      >
        {icons.up}
      </IconButton>
      <IconButton
        label={words.down}
        disabled={last || pending}
        onClick={() => move(1)}
        className="size-9 disabled:opacity-40"
      >
        {icons.down}
      </IconButton>
      {said ? (
        <span role="status" className="text-text-primary text-sm">
          {said}
        </span>
      ) : null}
    </span>
  );
}
