"use client";

// A person decides a document of the case (parity CA-040): accept, or refuse with the reason the client reads (OneJur's
// own reason offered, to keep or rewrite). Where OneJur already decided, the same acts change it, behind "Mudar".
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { decideDocumentAction } from "./actions.ts";

export interface DecisionWords {
  accept: string;
  refuse: string;
  change: string;
  cancel: string;
  reason: string;
  reasonHint: string;
  saving: string;
  accepted: string;
  refused: string;
  errors: Record<string, string>;
  failed: string;
}

export function DocumentDecision({
  caseId,
  document,
  open,
  reason,
  words,
}: {
  caseId: string;
  document: string;
  /** Shown at once (the document waits for a person); otherwise behind "Mudar a decisão". */
  open: boolean;
  /** The reason offered for a refusal. */
  reason: string;
  words: DecisionWords;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [shown, setShown] = useState(open);
  const [refusing, setRefusing] = useState(false);
  const [text, setText] = useState(reason);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);

  const decide = (accept: boolean) =>
    start(async () => {
      setSaid(null);
      const done = await decideDocumentAction(caseId, document, accept, accept ? "" : text);
      if (!done.ok) {
        setSaid({ text: words.errors[done.code] ?? words.failed, error: true });
        return;
      }
      setSaid({ text: accept ? words.accepted : words.refused, error: false });
      setRefusing(false);
      setShown(open);
      router.refresh();
    });

  if (!shown) {
    return (
      <div>
        <Button variant="text" size="sm" onClick={() => setShown(true)}>
          {words.change}
        </Button>
        {said ? <p className="text-text-primary m-0 text-sm">{said.text}</p> : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {refusing ? (
        <TextAreaField
          name={`motivo-${document}`}
          label={words.reason}
          hint={words.reasonHint}
          value={text}
          maxLength={400}
          rows={2}
          onChange={(event) => setText(event.currentTarget.value)}
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        {refusing ? (
          <>
            <Button size="sm" onClick={() => decide(false)} disabled={pending}>
              {pending ? words.saving : words.refuse}
            </Button>
            <Button size="sm" variant="text" onClick={() => setRefusing(false)} disabled={pending}>
              {words.cancel}
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" onClick={() => decide(true)} disabled={pending}>
              {pending ? words.saving : words.accept}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setRefusing(true)} disabled={pending}>
              {words.refuse}
            </Button>
            {open ? null : (
              <Button size="sm" variant="text" onClick={() => setShown(false)} disabled={pending}>
                {words.cancel}
              </Button>
            )}
          </>
        )}
      </div>
      {said ? (
        <p role="status" className="text-text-primary m-0 flex items-center gap-2 text-sm">
          <span aria-hidden className={`size-2 shrink-0 rounded-full ${said.error ? "bg-error" : "bg-success"}`} />
          {said.text}
        </p>
      ) : null}
    </div>
  );
}
