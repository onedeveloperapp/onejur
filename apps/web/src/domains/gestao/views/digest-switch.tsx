"use client";

// The switch of the person's own weekly summary (parity TR-080), in their settings: on until they stop it; what came
// of the click is said beside it, and a refusal says why. Every word comes from the server.
import { useOptimistic, useState, useTransition } from "react";
import { Notice } from "../../../ui/notice.tsx";

export interface DigestSwitchWords {
  label: string;
  hint: string;
  on: string;
  off: string;
  failed: string;
  errors: Record<string, string>;
}

export function DigestSwitch({
  on,
  words,
  run,
}: {
  on: boolean;
  words: DigestSwitchWords;
  run: (on: boolean) => Promise<{ code: string | null }>;
}) {
  const [shown, setShown] = useOptimistic(on);
  const [said, setSaid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          role="switch"
          checked={shown}
          disabled={pending}
          onChange={(event) => {
            const next = event.target.checked;
            start(async () => {
              setShown(next);
              const { code } = await run(next).catch(() => ({ code: "failed" }));
              setError(code ? (words.errors[code] ?? words.failed) : null);
              setSaid(code ? null : next ? words.on : words.off);
            });
          }}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className="bg-grey-200 peer-checked:bg-primary peer-focus-visible:outline-primary after:bg-background-paper relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:transition-transform peer-checked:after:translate-x-5"
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-text-primary font-semibold">{words.label}</span>
          <span className="text-text-muted text-sm">{words.hint}</span>
        </span>
      </label>
      {said ? (
        <span role="status" className="text-text-secondary-dark text-sm">
          {said}
        </span>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}
