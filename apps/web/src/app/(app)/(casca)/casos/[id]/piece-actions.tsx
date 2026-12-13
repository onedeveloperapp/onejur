"use client";

// The acts on a piece (parity IA-034, IA-037, IA-038, IA-050): its text read and, when the lawyer wants, changed by hand
// (the rule reads it again when it is kept); a new version asked of OneJur, saying what to change; and the approval,
// once, of the version and hash on the screen, which the gate allows only with nothing left to look at. What came of
// each act is said where the person acted; what was typed is kept when the server refuses.
import { fillGaps } from "@onejur/rules/modelos";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { Switch } from "../../../../../ui/switch.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import {
  approvePieceAction,
  assumeSourcesAction,
  requestPieceAction,
  revisePieceAction,
  savePieceAction,
} from "./actions.ts";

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

export interface FillWords {
  title: string;
  fill: string;
  filled: string;
  askOne: string;
  asked: string;
  askNote: string;
  times: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
}

/**
 * What a piece lacks, each gap a field with its own words (parity IA-040): "Completar o texto" writes the answers in
 * place of every mark and keeps a lawyer's version, read again by the rule; or OneJur is asked to complete it from the
 * case, the account and the accepted documents, keeping the mark where nothing says what is missing.
 */
export function PieceFill({
  caseId,
  piece,
  body,
  gaps,
  words,
}: {
  caseId: string;
  piece: string;
  body: string;
  gaps: { mark: string; label: string; times: number }[];
  words: FillWords;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const run = async (act: () => Promise<{ code: string | null }>, done: string) => {
    setBusy(true);
    setSaid(null);
    const result = await act().catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    setSaid(done);
    start(() => router.refresh());
  };
  const filledAny = Object.values(answers).some((value) => value.trim() !== "");
  return (
    <div className="border-grey-100 flex flex-col gap-3 rounded-lg border p-4">
      <span className="text-text-primary text-sm font-semibold">{words.title}</span>
      {gaps.map((gap) => (
        <Field
          key={gap.mark}
          name={`lacuna-${piece}-${gap.mark}`}
          label={gap.label || gap.mark}
          hint={gap.times > 1 ? words.times.replace("{times}", String(gap.times)) : undefined}
          value={answers[gap.mark] ?? ""}
          maxLength={2000}
          onChange={(event) => setAnswers((was) => ({ ...was, [gap.mark]: event.target.value }))}
        />
      ))}
      <span className="flex flex-wrap items-center gap-3">
        <Button
          disabled={busy || !filledAny}
          onClick={() => void run(() => savePieceAction(caseId, piece, fillGaps(body, answers)), words.filled)}
        >
          {busy ? words.working : words.fill}
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void run(() => revisePieceAction(caseId, piece, words.askNote), words.asked)}
        >
          {words.askOne}
        </Button>
      </span>
      {said ? (
        <p role="status" className="text-text-primary m-0 text-sm">
          {said}
        </p>
      ) : null}
    </div>
  );
}

export interface AssumeWords {
  title: string;
  line: string;
  confirm: string;
  assume: string;
  assumed: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
}

/**
 * The sources the library does not answer for, taken on by a lawyer for the version on screen (parity IA-041): the
 * list read, a box that says so, and the act; OneJur never takes a source on.
 */
export function PieceAssume({
  caseId,
  piece,
  version,
  hash,
  sources,
  words,
}: {
  caseId: string;
  piece: string;
  version: number;
  hash: string;
  sources: { key: string; label: string }[];
  words: AssumeWords;
}) {
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const assume = async () => {
    setBusy(true);
    setSaid(null);
    const result = await assumeSourcesAction(
      caseId,
      piece,
      version,
      hash,
      sources.map((source) => source.key),
    ).catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    setSaid(words.assumed);
    start(() => router.refresh());
  };
  return (
    <div className="border-grey-100 flex flex-col gap-3 rounded-lg border p-4">
      <span className="text-text-primary text-sm font-semibold">{words.title}</span>
      <p className="text-text-secondary-dark m-0 text-sm">{words.line}</p>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {sources.map((source) => (
          <li key={source.key} className="text-text-primary text-sm">
            {source.label}
          </li>
        ))}
      </ul>
      <Switch label={words.confirm} checked={sure} onChange={(event) => setSure(event.target.checked)} />
      <span className="flex flex-wrap items-center gap-3">
        <Button variant="outline" disabled={busy || !sure} onClick={() => void assume()}>
          {busy ? words.working : words.assume}
        </Button>
        {said ? (
          <span role="status" className="text-text-primary text-sm">
            {said}
          </span>
        ) : null}
      </span>
    </div>
  );
}
