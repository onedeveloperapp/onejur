"use client";

// The two acts of the copies' console (parity OP-033): "Fazer uma cópia agora", whose outcome is said beside the button
// that asked for it, and the link of a kept dump, which opens the download and says it lasts an hour. The words come
// from the server, already filled.
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Notice } from "../../../../ui/notice.tsx";

export function CopyNow({
  run,
  words,
}: {
  run: () => Promise<{ line: string | null; error: string | null }>;
  words: { label: string; working: string; failed: string };
}) {
  const [said, setSaid] = useState<{ line: string | null; error: string | null } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="primary"
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setSaid(await run().catch(() => ({ line: null, error: words.failed })));
          })
        }
      >
        {pending ? words.working : words.label}
      </Button>
      {said?.line ? <Notice tone="success">{said.line}</Notice> : null}
      {said?.error ? <Notice tone="error">{said.error}</Notice> : null}
    </div>
  );
}

export function DumpLink({
  run,
  words,
}: {
  run: () => Promise<{ url: string | null; error: string | null }>;
  words: { label: string; working: string; ready: string; failed: string };
}) {
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const answer = await run().catch(() => ({ url: null, error: words.failed }));
            if (answer.url) {
              window.location.assign(answer.url);
              setSaid({ ok: true, text: words.ready });
            } else setSaid({ ok: false, text: answer.error ?? words.failed });
          })
        }
      >
        {pending ? words.working : words.label}
      </Button>
      {said ? (
        <span role="status" className="text-text-muted max-w-xs text-right text-xs break-words">
          {said.text}
        </span>
      ) : null}
    </span>
  );
}
