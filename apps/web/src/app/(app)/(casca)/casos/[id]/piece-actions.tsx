"use client";

// The acts on a piece (parity IA-034, IA-037, IA-038, IA-050): its text read and, when the lawyer wants, changed by hand
// (the rule reads it again when it is kept); a new version asked of OneJur, saying what to change; and the approval,
// once, of the version and hash on the screen, which the gate allows only with nothing left to look at. What came of
// each act is said where the person acted; what was typed is kept when the server refuses. Since the review of
// 2026-12-17: the approval is confirmed with what follows from it (caso-22); the lawyer's version is written in a side
// panel, kept in this browser until it is saved, and never saved over a version written meanwhile (caso-8, biblioteca-20).
import { fillGaps } from "@onejur/rules/modelos";
import { XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ConfirmButton } from "../../../../../ui/acts-menu.tsx";
import { Button } from "../../../../../ui/button.tsx";
import { Drawer } from "../../../../../ui/drawer.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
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
  approveTitle: string;
  approveLine: string;
  approving: string;
  approved: string;
  blocked: string;
  editTitle: string;
  close: string;
  draftKept: string;
  /** "{version}" left to fill. */
  versionMoved: string;
  /** "{version}" left to fill. */
  useNew: string;
  request: string;
  requested: string;
  again: string;
  working: string;
  cancel: string;
  failed: string;
  errors: Record<string, string>;
}

type Open = "none" | "edit" | "revise";

/** Where the lawyer's version waits in this browser until it is saved: one per piece. */
const draftKey = (piece: string) => `onejur:peca:${piece}`;

function readDraft(piece: string): { version: number; text: string } | null {
  try {
    const raw = window.sessionStorage.getItem(draftKey(piece));
    const kept = raw ? (JSON.parse(raw) as { version?: unknown; text?: unknown }) : null;
    return kept && typeof kept.version === "number" && typeof kept.text === "string"
      ? { version: kept.version, text: kept.text }
      : null;
  } catch {
    return null;
  }
}

function keepDraft(piece: string, version: number, text: string) {
  try {
    window.sessionStorage.setItem(draftKey(piece), JSON.stringify({ version, text }));
  } catch {
    // A browser that keeps nothing still has the text on the screen.
  }
}

function dropDraft(piece: string) {
  try {
    window.sessionStorage.removeItem(draftKey(piece));
  } catch {
    // Nothing kept, nothing to drop.
  }
}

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
  // The version the lawyer's text began from: a newer one written meanwhile is never saved over.
  const [base, setBase] = useState(version);
  const [restored, setRestored] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const moved = open === "edit" && version !== base;
  useEffect(() => {
    if (open === "edit") keepDraft(piece, base, text);
  }, [open, piece, base, text]);
  const startEdit = () => {
    const kept = readDraft(piece);
    if (kept && kept.text !== body) {
      setText(kept.text);
      setBase(kept.version);
      setRestored(true);
    } else {
      setText(body);
      setBase(version);
      setRestored(false);
    }
    setOpen("edit");
  };
  const leaveEdit = () => {
    dropDraft(piece);
    setOpen("none");
  };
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
        <Drawer
          title={words.editTitle}
          closeLabel={words.close}
          closeIcon={<XIcon size={22} aria-hidden />}
          onClose={leaveEdit}
          wide
          footer={
            <span className="flex flex-wrap gap-3">
              <Button
                disabled={busy || moved || text.trim().length < 50}
                onClick={() =>
                  void run(
                    () => savePieceAction(caseId, piece, text, base),
                    words.savedText,
                    () => {
                      dropDraft(piece);
                      setOpen("none");
                    },
                  )
                }
              >
                {busy ? words.working : words.saveText}
              </Button>
              {moved ? (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setText(body);
                    setBase(version);
                    setRestored(false);
                  }}
                >
                  {words.useNew.split("{version}").join(String(version))}
                </Button>
              ) : null}
            </span>
          }
        >
          {restored && !moved ? <Notice tone="info">{words.draftKept}</Notice> : null}
          {moved ? <Notice tone="warning">{words.versionMoved.split("{version}").join(String(version))}</Notice> : null}
          <TextAreaField
            name={`peca-${piece}`}
            label={words.editLabel}
            value={text}
            rows={24}
            maxLength={300000}
            onChange={(event) => setText(event.target.value)}
          />
          {said ? (
            <p role="status" className="text-text-primary m-0 text-sm">
              {said}
            </p>
          ) : null}
        </Drawer>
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
      {open !== "revise" ? (
        <span className="flex flex-wrap items-center gap-3">
          {canApprove && blocked ? <Button disabled>{words.approve}</Button> : null}
          {canApprove && !blocked ? (
            <ConfirmButton
              variant="primary"
              act={{
                key: `aprovar-${piece}-${version}`,
                label: words.approve,
                title: words.approveTitle.split("{version}").join(String(version)),
                line: words.approveLine,
                confirm: words.approve,
                run: () => approvePieceAction(caseId, piece, version, hash).catch(() => ({ code: "failed" })),
                outcome: { title: words.approved },
              }}
              words={{
                back: words.cancel,
                confirm: words.approve,
                save: words.approve,
                working: words.approving,
                failed: words.failed,
                errors: words.errors,
              }}
            />
          ) : null}
          {canRevise ? (
            <Button variant="outline" disabled={busy} onClick={() => setOpen("revise")}>
              {words.revise}
            </Button>
          ) : null}
          {canApprove ? (
            <Button variant="text" disabled={busy} onClick={startEdit}>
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
  version,
  body,
  gaps,
  words,
}: {
  caseId: string;
  piece: string;
  /** The version whose marks are filled: a version written meanwhile is never saved over. */
  version: number;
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
          onClick={() => void run(() => savePieceAction(caseId, piece, fillGaps(body, answers), version), words.filled)}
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
