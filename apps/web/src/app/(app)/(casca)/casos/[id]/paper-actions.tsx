"use client";

// A person acts on a paper of the case (parity CA-047): asks it issued again, where it waited for a fact or its issue
// failed, or cancels it with the reason, behind a second step, since a cancelled paper stays cancelled.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { cancelPaperAction, retryPaperAction } from "./actions.ts";

export interface PaperWords {
  retry: string;
  cancel: string;
  back: string;
  reason: string;
  reasonHint: string;
  confirm: string;
  saving: string;
  retried: string;
  cancelled: string;
  errors: Record<string, string>;
  failed: string;
}

export function PaperActions({
  caseId,
  paper,
  retry,
  words,
}: {
  caseId: string;
  paper: string;
  /** The paper waits for a fact or failed: it may be tried again. */
  retry: boolean;
  words: PaperWords;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [cancelling, setCancelling] = useState(false);
  const [text, setText] = useState("");
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);

  const run = (work: () => Promise<{ ok: true } | { ok: false; code: string }>, done: string) =>
    start(async () => {
      setSaid(null);
      const result = await work();
      if (!result.ok) {
        setSaid({ text: words.errors[result.code] ?? words.failed, error: true });
        return;
      }
      setSaid({ text: done, error: false });
      setCancelling(false);
      router.refresh();
    });

  return (
    <div className="flex w-full flex-col gap-2">
      {cancelling ? (
        <div className="flex flex-col gap-2">
          <TextAreaField
            name={`motivo-cancelar-${paper}`}
            label={words.reason}
            hint={words.reasonHint}
            value={text}
            rows={2}
            maxLength={400}
            onChange={(event) => setText(event.currentTarget.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => run(() => cancelPaperAction(caseId, paper, text), words.cancelled)}
            >
              {pending ? words.saving : words.confirm}
            </Button>
            <Button size="sm" variant="text" onClick={() => setCancelling(false)} disabled={pending}>
              {words.back}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {retry ? (
            <Button
              size="sm"
              disabled={pending}
              onClick={() => run(() => retryPaperAction(caseId, paper), words.retried)}
            >
              {pending ? words.saving : words.retry}
            </Button>
          ) : null}
          <Button size="sm" variant="text" onClick={() => setCancelling(true)} disabled={pending}>
            {words.cancel}
          </Button>
        </div>
      )}
      {said ? (
        <p role="status" className="text-text-primary m-0 flex items-center gap-2 text-sm">
          <span aria-hidden className={`size-2 shrink-0 rounded-full ${said.error ? "bg-error" : "bg-success"}`} />
          {said.text}
        </p>
      ) : null}
    </div>
  );
}
