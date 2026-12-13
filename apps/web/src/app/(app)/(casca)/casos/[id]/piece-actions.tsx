"use client";

// The acts on a piece (parity IA-034, IA-037, IA-038, IA-050): its text read and, when the lawyer wants, changed by hand
// (the rule reads it again when it is kept); a new version asked of OneJur, saying what to change; and the approval,
// once, of the version and hash on the screen, which the gate allows only with nothing left to look at. What came of
// each act is said where the person acted; what was typed is kept when the server refuses.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { approvePieceAction, requestPieceAction, revisePieceAction, savePieceAction } from "./actions.ts";

export interface PieceWords {
  edit: string;
  editLabel: string;
  saveText: string;
  savedText: string;
  revise: string;
  reviseLabel: string;
  reviseHint: string;
  reviseSend: string;
  revised: string;
  approve: string;
  approved: string;
  blocked: string;
  request: string;
  requested: string;
  again: string;
  working: string;
  cancel: string;
  failed: string;
  errors: Record<string, string>;
}

type Open = "none" | "edit" | "revise";

export function PieceActions({
  caseId,
  piece,
  version,
  hash,
  body,
  blocked,
  canApprove,
  canRevise,
  words,
}: {
  caseId: string;
  piece: string;
  version: number;
  hash: string;
  body: string;
  blocked: boolean;
  canApprove: boolean;
  canRevise: boolean;
  words: PieceWords;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Open>("none");
  const [text, setText] = useState(body);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const run = async (act: () => Promise<{ code: string | null }>, done: string, after?: () => void) => {
    setBusy(true);
    setSaid(null);
    const result = await act().catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    after?.();
    setSaid(done);
    start(() => router.refresh());
  };
  return (
    <div className="flex flex-col gap-3">
      {open === "edit" ? (
        <div className="flex flex-col gap-3">
          <TextAreaField
            name={`peca-${piece}`}
            label={words.editLabel}
            value={text}
            rows={20}
            maxLength={300000}
            onChange={(event) => setText(event.target.value)}
          />
          <span className="flex flex-wrap gap-3">
            <Button
              disabled={busy || text.trim().length < 50}
              onClick={() =>
                void run(
                  () => savePieceAction(caseId, piece, text),
                  words.savedText,
                  () => setOpen("none"),
                )
              }
            >
              {busy ? words.working : words.saveText}
            </Button>
            <Button variant="text" onClick={() => setOpen("none")} disabled={busy}>
              {words.cancel}
            </Button>
          </span>
        </div>
      ) : null}
      {open === "revise" ? (
        <div className="flex flex-col gap-3">
          <TextAreaField
            name={`ajuste-${piece}`}
            label={words.reviseLabel}
            hint={words.reviseHint}
            value={note}
            rows={3}
            maxLength={2000}
            onChange={(event) => setNote(event.target.value)}
          />
          <span className="flex flex-wrap gap-3">
            <Button
              disabled={busy || note.trim().length < 3}
              onClick={() =>
                void run(
                  () => revisePieceAction(caseId, piece, note),
                  words.revised,
                  () => {
                    setNote("");
                    setOpen("none");
                  },
                )
              }
            >
              {busy ? words.working : words.reviseSend}
            </Button>
            <Button variant="text" onClick={() => setOpen("none")} disabled={busy}>
              {words.cancel}
            </Button>
          </span>
        </div>
      ) : null}
      {open === "none" ? (
        <span className="flex flex-wrap items-center gap-3">
          {canApprove ? (
            <Button
              disabled={busy || blocked}
              onClick={() => void run(() => approvePieceAction(caseId, piece, version, hash), words.approved)}
            >
              {busy ? words.working : words.approve}
            </Button>
          ) : null}
          {canRevise ? (
            <Button variant="outline" disabled={busy} onClick={() => setOpen("revise")}>
              {words.revise}
            </Button>
          ) : null}
          {canApprove ? (
            <Button variant="text" disabled={busy} onClick={() => setOpen("edit")}>
              {words.edit}
            </Button>
          ) : null}
        </span>
      ) : null}
      {blocked && canApprove && open === "none" ? <p className="text-text-muted m-0 text-sm">{words.blocked}</p> : null}
      {said ? (
        <p role="status" className="text-text-primary m-0 text-sm">
          {said}
        </p>
      ) : null}
    </div>
  );
}

/** "Escrever a petição" for a lawsuit with no piece, or "Pedir de novo" for one that failed. */
export function PieceStart({
  caseId,
  lawsuit,
  piece,
  words,
}: {
  caseId: string;
  lawsuit: string | null;
  piece: string | null;
  words: PieceWords;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const ask = async () => {
    setBusy(true);
    setSaid(null);
    const result = await (
      piece ? revisePieceAction(caseId, piece, "") : requestPieceAction(caseId, lawsuit ?? "")
    ).catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    setSaid(words.requested);
    start(() => router.refresh());
  };
  return (
    <span className="flex flex-wrap items-center gap-3">
      <Button disabled={busy} onClick={() => void ask()}>
        {busy ? words.working : piece ? words.again : words.request}
      </Button>
      {said ? (
        <span role="status" className="text-text-primary text-sm">
          {said}
        </span>
      ) : null}
    </span>
  );
}
