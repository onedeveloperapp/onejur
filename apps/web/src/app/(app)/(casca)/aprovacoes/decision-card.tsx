"use client";

// One answer of the AI that waits for a person (TR-047): approve as it came, correct and approve (the order of an
// account's facts, written again), refuse with the reason, or send back with what to change where the task reads it.
// A person whose function does not decide it reads it only. What came of the decision is said in the card; what was
// typed stays when the server refuses.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import { decideAction } from "./actions.ts";

export interface DecisionWords {
  approve: string;
  approveEdited: string;
  correct: string;
  reject: string;
  rejectReason: string;
  returnIt: string;
  returnNote: string;
  confirm: string;
  back: string;
  done: string;
  doneBefore: string;
  working: string;
  failed: string;
  cannot: string;
  errors: Record<string, string>;
}

type Mode = "idle" | "correct" | "reject" | "return";

export function DecisionActs({
  approval,
  canDecide,
  revisable,
  editable,
  words,
}: {
  approval: string;
  canDecide: boolean;
  revisable: boolean;
  /** The text a person may correct before approving (the order of the facts), with the key it goes back under. */
  editable: { key: string; text: string; output: Record<string, unknown> } | null;
  words: DecisionWords;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("idle");
  const [text, setText] = useState(editable?.text ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [, start] = useTransition();
  if (!canDecide) return <span className="text-text-muted text-sm">{words.cannot}</span>;
  const run = async (verdict: "approved" | "rejected" | "returned", output: Record<string, unknown> | null) => {
    setBusy(true);
    setSaid(null);
    const result = await decideAction({
      approval,
      verdict,
      output,
      note: verdict === "approved" ? null : note.trim() || null,
    }).catch(() => ({ code: "failed", outcome: null }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    setDone(true);
    setSaid(result.outcome === "already_decided" ? words.doneBefore : words.done);
    start(() => router.refresh());
  };
  if (done) {
    return (
      <span role="status" className="text-text-secondary-dark text-sm">
        {said}
      </span>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {mode === "correct" && editable ? (
        <TextAreaField
          name={`texto-${approval}`}
          label={words.correct}
          value={text}
          rows={10}
          maxLength={20000}
          onChange={(event) => setText(event.target.value)}
        />
      ) : null}
      {mode === "reject" || mode === "return" ? (
        <TextAreaField
          name={`motivo-${approval}`}
          label={mode === "reject" ? words.rejectReason : words.returnNote}
          value={note}
          rows={3}
          maxLength={2000}
          onChange={(event) => setNote(event.target.value)}
        />
      ) : null}
      <span className="flex flex-wrap gap-2">
        {mode === "idle" ? (
          <>
            <Button size="sm" disabled={busy} onClick={() => void run("approved", null)}>
              {busy ? words.working : words.approve}
            </Button>
            {editable ? (
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setMode("correct")}>
                {words.correct}
              </Button>
            ) : null}
            {revisable ? (
              <Button size="sm" variant="text" disabled={busy} onClick={() => setMode("return")}>
                {words.returnIt}
              </Button>
            ) : null}
            <Button size="sm" variant="text" disabled={busy} onClick={() => setMode("reject")}>
              {words.reject}
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                void (mode === "correct" && editable
                  ? run("approved", { ...editable.output, [editable.key]: text })
                  : run(mode === "reject" ? "rejected" : "returned", null))
              }
            >
              {busy ? words.working : mode === "correct" ? words.approveEdited : words.confirm}
            </Button>
            <Button size="sm" variant="text" disabled={busy} onClick={() => setMode("idle")}>
              {words.back}
            </Button>
          </>
        )}
      </span>
      {said ? (
        <span role="status" className="text-text-primary text-sm">
          {said}
        </span>
      ) : null}
    </div>
  );
}
