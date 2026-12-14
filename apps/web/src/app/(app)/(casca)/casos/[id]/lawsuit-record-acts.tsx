"use client";

// The court's system OneJur named for a lawsuit, approved or not with why (TB-017), and the class and subject of a
// lawsuit of an area, confirmed or written by a lawyer (TB-019). What came of each act is said where the person acted;
// what was typed is kept when the server refuses.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { confirmClassAction, decideSystemAction } from "./actions.ts";

export interface RecordWords {
  approve: string;
  approved: string;
  refuse: string;
  refuseReason: string;
  refused: string;
  className: string;
  subject: string;
  confirm: string;
  confirmed: string;
  back: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
}

function useRun(words: RecordWords) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const run = async (act: () => Promise<{ code: string | null }>, ok: string, after?: () => void) => {
    setBusy(true);
    setSaid(null);
    const result = await act().catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    after?.();
    setSaid(ok);
    start(() => router.refresh());
  };
  return { busy, said, run };
}

const Said = ({ said }: { said: string | null }) =>
  said ? (
    <p className="text-text-primary m-0 text-sm" role="status">
      {said}
    </p>
  ) : null;

export function SystemDecision({ caseId, lawsuit, words }: { caseId: string; lawsuit: string; words: RecordWords }) {
  const { busy, said, run } = useRun(words);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <div className="flex flex-col gap-2">
      {!open ? (
        <span className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void run(() => decideSystemAction(caseId, lawsuit, true, ""), words.approved)}
          >
            {busy ? words.working : words.approve}
          </Button>
          <Button size="sm" variant="text" disabled={busy} onClick={() => setOpen(true)}>
            {words.refuse}
          </Button>
        </span>
      ) : (
        <div className="flex flex-col gap-2">
          <Field
            name={`recusa-${lawsuit}`}
            label={words.refuseReason}
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
          />
          <span className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy || reason.trim().length < 4}
              onClick={() =>
                void run(
                  () => decideSystemAction(caseId, lawsuit, false, reason),
                  words.refused,
                  () => setOpen(false),
                )
              }
            >
              {busy ? words.working : words.refuse}
            </Button>
            <Button size="sm" variant="text" disabled={busy} onClick={() => setOpen(false)}>
              {words.back}
            </Button>
          </span>
        </div>
      )}
      <Said said={said} />
    </div>
  );
}

export function ClassConfirm({
  caseId,
  lawsuit,
  className,
  subject,
  words,
}: {
  caseId: string;
  lawsuit: string;
  className: string;
  subject: string;
  words: RecordWords;
}) {
  const { busy, said, run } = useRun(words);
  const [klass, setKlass] = useState(className);
  const [topic, setTopic] = useState(subject);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <Field
          name={`classe-${lawsuit}`}
          label={words.className}
          value={klass}
          maxLength={80}
          onChange={(e) => setKlass(e.target.value)}
        />
        <Field
          name={`assunto-${lawsuit}`}
          label={words.subject}
          value={topic}
          maxLength={300}
          onChange={(e) => setTopic(e.target.value)}
        />
      </div>
      <span>
        <Button
          size="sm"
          disabled={busy || klass.trim().length < 3 || topic.trim().length < 3}
          onClick={() => void run(() => confirmClassAction(caseId, lawsuit, klass, topic), words.confirmed)}
        >
          {busy ? words.working : words.confirm}
        </Button>
      </span>
      <Said said={said} />
    </div>
  );
}
