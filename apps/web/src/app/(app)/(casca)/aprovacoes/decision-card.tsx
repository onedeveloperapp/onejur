"use client";

// One answer of the AI that waits for a person (TR-047), decided in the words of what it is about. A document's check:
// accept the document, refuse it with the reason the client reads (OneJur's own reason offered, to change), whatever
// OneJur suggested, or turn the suggestion down, which leaves the document to a person on its case. An order of the
// facts: approve as it came, correct and approve, refuse with the reason, or send back with what to change. A person
// whose function does not decide it reads it only. What came of the decision is said in the card, one sentence per
// verdict, and above the queue (useQueue), where it stays after the queue is read again; what was typed stays when the
// server refuses.
import Link from "next/link";
import { useState } from "react";
import { Button } from "../../../../ui/button.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import { clock } from "../../../../ui/time.ts";
import { decideAction } from "./actions.ts";
import { useQueue } from "./queue.tsx";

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
  acceptDoc: string;
  refuseDoc: string;
  refuseDocReason: string;
  refuseDocHint: string;
  refuseDocConfirm: string;
  turnDown: string;
  turnDownReason: string;
  turnDownHint: string;
  turnDownConfirm: string;
  reasonShort: string;
  done: {
    docAccepted: string;
    docRefused: string;
    docTurnedDown: string;
    approved: string;
    edited: string;
    rejected: string;
    returned: string;
  };
  doneBefore: string;
  working: string;
  failed: string;
  cannot: string;
  /** "Às {time}, no caso {number}: {what}", said above the queue. */
  saidCase: string;
  /** "Às {time}: {what}", for an answer with no case. */
  said: string;
  errors: Record<string, string>;
}

type Mode = "idle" | "correct" | "reject" | "return" | "refuse_doc" | "turn_down";
type Outcome = keyof DecisionWords["done"];

/** The reason a refused document keeps for the client: 3 to 400 letters (private.case_document_apply). */
const DOC_REASON = { min: 3, max: 400 };

export function DecisionActs({
  approval,
  kind,
  canDecide,
  revisable,
  output,
  caseNumber,
  caseLink,
  words,
}: {
  approval: string;
  kind: "document" | "chronology";
  canDecide: boolean;
  revisable: boolean;
  /** What the AI answered, sent back as the person left it. */
  output: Record<string, unknown>;
  caseNumber: number | null;
  /** Where the document or the account waits on its case. */
  caseLink: { href: string; label: string } | null;
  words: DecisionWords;
}) {
  const queue = useQueue();
  const suggested = typeof output.motivo === "string" && output.decisao === "recusar" ? output.motivo : "";
  const [mode, setMode] = useState<Mode>("idle");
  const [text, setText] = useState(typeof output.cronologia === "string" ? output.cronologia : "");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState(suggested);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [done, setDone] = useState<Outcome | "before" | null>(null);
  if (canDecide === false) return <span className="text-text-muted text-sm">{words.cannot}</span>;

  const run = async (
    verdict: "approved" | "rejected" | "returned",
    sent: Record<string, unknown> | null,
    outcome: Outcome,
    typed: string | null,
  ) => {
    setBusy(true);
    setSaid(null);
    const result = await decideAction({ approval, verdict, output: sent, note: typed?.trim() || null }).catch(() => ({
      code: "failed",
      outcome: null,
    }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    const before = result.outcome === "already_decided";
    setDone(before ? "before" : outcome);
    const what = before ? words.doneBefore : words.done[outcome];
    const time = clock(new Date());
    queue?.report(
      caseNumber !== null
        ? words.saidCase.replace("{time}", time).replace("{number}", String(caseNumber)).replace("{what}", what)
        : words.said.replace("{time}", time).replace("{what}", what),
    );
  };

  if (done) {
    return (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span role="status" className="text-text-primary text-sm font-semibold">
          {done === "before" ? words.doneBefore : words.done[done]}
        </span>
        {done === "docTurnedDown" || done === "rejected" ? (
          caseLink ? (
            <Link className="text-primary text-sm font-semibold" href={caseLink.href}>
              {caseLink.label}
            </Link>
          ) : null
        ) : null}
      </span>
    );
  }

  const reasonOk = (value: string) => value.trim().length >= DOC_REASON.min;
  const buttons =
    mode === "idle" ? (
      kind === "document" ? (
        <>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => void run("approved", { ...output, decisao: "aceitar" }, "docAccepted", null)}
          >
            {busy ? words.working : words.acceptDoc}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setMode("refuse_doc")}>
            {words.refuseDoc}
          </Button>
          <Button size="sm" variant="text" disabled={busy} onClick={() => setMode("turn_down")}>
            {words.turnDown}
          </Button>
        </>
      ) : (
        <>
          <Button size="sm" disabled={busy} onClick={() => void run("approved", null, "approved", null)}>
            {busy ? words.working : words.approve}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setMode("correct")}>
            {words.correct}
          </Button>
          {revisable ? (
            <Button size="sm" variant="text" disabled={busy} onClick={() => setMode("return")}>
              {words.returnIt}
            </Button>
          ) : null}
          <Button size="sm" variant="text" disabled={busy} onClick={() => setMode("reject")}>
            {words.reject}
          </Button>
        </>
      )
    ) : (
      <>
        <Button
          size="sm"
          disabled={
            busy ||
            (mode === "refuse_doc" && !reasonOk(reason)) ||
            ((mode === "turn_down" || mode === "reject" || mode === "return") && note.trim() === "")
          }
          onClick={() => {
            if (mode === "correct") void run("approved", { ...output, cronologia: text }, "edited", null);
            else if (mode === "refuse_doc")
              void run("approved", { ...output, decisao: "recusar", motivo: reason.trim() }, "docRefused", null);
            else if (mode === "turn_down") void run("rejected", null, "docTurnedDown", note);
            else if (mode === "reject") void run("rejected", null, "rejected", note);
            else void run("returned", null, "returned", note);
          }}
        >
          {busy
            ? words.working
            : mode === "correct"
              ? words.approveEdited
              : mode === "refuse_doc"
                ? words.refuseDocConfirm
                : mode === "turn_down"
                  ? words.turnDownConfirm
                  : words.confirm}
        </Button>
        <Button size="sm" variant="text" disabled={busy} onClick={() => setMode("idle")}>
          {words.back}
        </Button>
      </>
    );

  return (
    <div className="flex flex-col gap-3">
      {mode === "correct" ? (
        <TextAreaField
          name={`texto-${approval}`}
          label={words.correct}
          value={text}
          rows={10}
          maxLength={20000}
          onChange={(event) => setText(event.target.value)}
        />
      ) : null}
      {mode === "refuse_doc" ? (
        <TextAreaField
          name={`motivo-cliente-${approval}`}
          label={words.refuseDocReason}
          hint={reason.trim() !== "" && !reasonOk(reason) ? words.reasonShort : words.refuseDocHint}
          value={reason}
          rows={3}
          maxLength={DOC_REASON.max}
          onChange={(event) => setReason(event.target.value)}
        />
      ) : null}
      {mode === "reject" || mode === "return" || mode === "turn_down" ? (
        <TextAreaField
          name={`motivo-${approval}`}
          label={mode === "reject" ? words.rejectReason : mode === "return" ? words.returnNote : words.turnDownReason}
          hint={mode === "turn_down" ? words.turnDownHint : undefined}
          value={note}
          rows={3}
          maxLength={2000}
          onChange={(event) => setNote(event.target.value)}
        />
      ) : null}
      <span className="flex flex-wrap gap-2">{buttons}</span>
      {said ? (
        <span role="status" className="text-text-primary text-sm">
          {said}
        </span>
      ) : null}
    </div>
  );
}
