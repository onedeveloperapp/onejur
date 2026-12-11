"use client";

// A person acts on the signature of an issued paper (parity CA-049, CA-050): sends it to be signed (where the firm
// asks a person to, or again after a request ended), asks OneJur to read an open one at its provider now, or cancels
// one with the reason, behind a second step, since the client's address stops working.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { cancelSignatureAction, refreshSignatureAction, sendForSignatureAction } from "./actions.ts";

export interface SignatureWords {
  send: string;
  sendAgain: string;
  refresh: string;
  cancel: string;
  back: string;
  reason: string;
  reasonHint: string;
  confirm: string;
  saving: string;
  sent: string;
  refreshed: string;
  cancelled: string;
  errors: Record<string, string>;
  failed: string;
}

export function SignatureActions({
  caseId,
  paper,
  envelope,
  send,
  refresh,
  cancel,
  words,
}: {
  caseId: string;
  paper: string;
  /** The request the other acts are on; null while none was made. */
  envelope: string | null;
  /** None, again after one ended, or nothing to send. */
  send: "first" | "again" | null;
  refresh: boolean;
  cancel: boolean;
  words: SignatureWords;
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

  if (!send && !refresh && !cancel) return null;
  return (
    <div className="flex w-full flex-col gap-2">
      {cancelling && envelope ? (
        <div className="flex flex-col gap-2">
          <TextAreaField
            name={`motivo-cancelar-envio-${envelope}`}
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
              onClick={() => run(() => cancelSignatureAction(caseId, envelope, text), words.cancelled)}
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
          {send ? (
            <Button
              size="sm"
              disabled={pending}
              onClick={() => run(() => sendForSignatureAction(caseId, paper), words.sent)}
            >
              {pending ? words.saving : send === "first" ? words.send : words.sendAgain}
            </Button>
          ) : null}
          {refresh && envelope ? (
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => run(() => refreshSignatureAction(caseId, envelope), words.refreshed)}
            >
              {words.refresh}
            </Button>
          ) : null}
          {cancel && envelope ? (
            <Button size="sm" variant="text" onClick={() => setCancelling(true)} disabled={pending}>
              {words.cancel}
            </Button>
          ) : null}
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
