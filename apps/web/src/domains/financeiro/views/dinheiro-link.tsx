"use client";

// The client's confirmation on their link that a part reached them (FI-064): one button, what came of it said in its
// place, in the firm's colour.
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";

export function LinkConfirm({
  act,
  words,
}: {
  act: () => Promise<{ code: string | null }>;
  words: { confirm: string; working: string; done: string; failed: string };
}) {
  const [line, setLine] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="flex flex-wrap items-center gap-3">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await act().catch(() => ({ code: "failed" }));
            setLine(result.code ? words.failed : words.done);
          })
        }
      >
        {pending ? words.working : words.confirm}
      </Button>
      {line ? (
        <span role="status" className="text-text-secondary-dark text-sm">
          {line}
        </span>
      ) : null}
    </span>
  );
}
