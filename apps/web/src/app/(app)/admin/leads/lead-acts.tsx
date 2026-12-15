"use client";

// The acts on one contact (SP-030): mark answered or back to waiting; delete with the reason, asked before it goes.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { answeredAction, deleteLeadAction } from "./actions.ts";

export function LeadActs({
  lead,
  answered,
  words,
}: {
  lead: string;
  answered: boolean;
  words: {
    answer: string;
    unanswer: string;
    remove: string;
    reason: string;
    confirm: string;
    back: string;
    working: string;
    failed: string;
    errors: Record<string, string>;
  };
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const run = async (act: () => Promise<{ code: string | null }>) => {
    setBusy(true);
    setSaid(null);
    const result = await act().catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    setAsking(false);
    start(() => router.refresh());
  };
  return (
    <div className="flex flex-col gap-2">
      {asking ? (
        <div className="flex flex-wrap items-end gap-2">
          <Field
            name={`motivo-${lead}`}
            label={words.reason}
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void run(() => deleteLeadAction(lead, reason))}
          >
            {busy ? words.working : words.confirm}
          </Button>
          <Button size="sm" variant="text" disabled={busy} onClick={() => setAsking(false)}>
            {words.back}
          </Button>
        </div>
      ) : (
        <span className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void run(() => answeredAction(lead, !answered))}
          >
            {busy ? words.working : answered ? words.unanswer : words.answer}
          </Button>
          <Button size="sm" variant="text" disabled={busy} onClick={() => setAsking(true)}>
            {words.remove}
          </Button>
        </span>
      )}
      {said ? (
        <span role="status" className="text-text-primary text-sm">
          {said}
        </span>
      ) : null}
    </div>
  );
}
