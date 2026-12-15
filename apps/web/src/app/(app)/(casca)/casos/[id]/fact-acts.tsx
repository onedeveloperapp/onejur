"use client";

// A fact OneJur read of a lawsuit's outcome, confirmed or corrected with why (parity TB-063); and a case OneJur closed,
// opened again with a click (TB-069). What came of each act is said where the person acted; the reason typed is kept
// when the server refuses it.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import {
  courseNowAction,
  factAction,
  historyAction,
  movementsSeenAction,
  pathAction,
  reopenAction,
} from "../../prazos/actions.ts";

export interface FactWords {
  confirm: string;
  confirmed: string;
  correct: string;
  reason: string;
  corrected: string;
  back: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
}

export function FactActs({
  caseId,
  fact,
  waiting,
  words,
}: {
  caseId: string;
  fact: string;
  waiting: boolean;
  words: FactWords;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [, start] = useTransition();
  const run = async (how: "confirm" | "correct", ok: string) => {
    setBusy(true);
    setSaid(null);
    const result = await factAction(caseId, { fact, how, reason: how === "correct" ? reason : "" }).catch(() => ({
      code: "failed",
    }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    setOpen(false);
    setSaid(ok);
    start(() => router.refresh());
  };
  return (
    <div className="flex flex-col gap-2">
      {!open ? (
        <span className="flex flex-wrap gap-2">
          {waiting ? (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void run("confirm", words.confirmed)}>
              {busy ? words.working : words.confirm}
            </Button>
          ) : null}
          <Button size="sm" variant="text" disabled={busy} onClick={() => setOpen(true)}>
            {words.correct}
          </Button>
        </span>
      ) : (
        <div className="flex flex-col gap-2">
          <Field
            name={`motivo-${fact}`}
            label={words.reason}
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
          />
          <span className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy || reason.trim().length < 4}
              onClick={() => void run("correct", words.corrected)}
            >
              {busy ? words.working : words.correct}
            </Button>
            <Button size="sm" variant="text" disabled={busy} onClick={() => setOpen(false)}>
              {words.back}
            </Button>
          </span>
        </div>
      )}
      {said ? (
        <p className="text-text-primary m-0 text-sm" role="status">
          {said}
        </p>
      ) : null}
    </div>
  );
}

export function ReopenCase({
  caseId,
  words,
}: {
  caseId: string;
  words: { reopen: string; reopened: string; working: string; failed: string; errors: Record<string, string> };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() =>
          void (async () => {
            setBusy(true);
            setSaid(null);
            const result = await reopenAction(caseId).catch(() => ({ code: "failed" }));
            setBusy(false);
            if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
            setSaid(words.reopened);
            start(() => router.refresh());
          })()
        }
      >
        {busy ? words.working : words.reopen}
      </Button>
      {said ? (
        <span className="text-text-primary text-sm" role="status">
          {said}
        </span>
      ) : null}
    </span>
  );
}

/**
 * A lawsuit's history read in the DJEN by its number (TB-030): asked by OneJur for an imported lawsuit in course (D31),
 * by a lawyer for any other, once, or again after a failure.
 */
export function AskHistory({
  caseId,
  lawsuit,
  again,
  words,
}: {
  caseId: string;
  lawsuit: string;
  again: boolean;
  words: {
    ask: string;
    askAgain: string;
    asked: string;
    working: string;
    failed: string;
    errors: Record<string, string>;
  };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="text"
        disabled={busy}
        onClick={() =>
          void (async () => {
            setBusy(true);
            setSaid(null);
            const result = await historyAction(caseId, lawsuit).catch(() => ({ code: "failed" }));
            setBusy(false);
            if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
            setSaid(words.asked);
            start(() => router.refresh());
          })()
        }
      >
        {busy ? words.working : again ? words.askAgain : words.ask}
      </Button>
      {said ? (
        <span className="text-text-primary text-sm" role="status">
          {said}
        </span>
      ) : null}
    </span>
  );
}

/** A lawsuit's course read now, or its new movements said seen (TB-061): what came of each said where it was pressed. */
export function CourseActs({
  caseId,
  lawsuit,
  unseen,
  words,
}: {
  caseId: string;
  lawsuit: string;
  unseen: number;
  words: {
    now: string;
    asked: string;
    seen: string;
    seenSaid: string;
    working: string;
    failed: string;
    errors: Record<string, string>;
  };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const run = async (act: () => Promise<{ code: string | null }>, ok: string) => {
    setBusy(true);
    setSaid(null);
    const result = await act().catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    setSaid(ok);
    start(() => router.refresh());
  };
  return (
    <span className="flex flex-wrap items-center gap-2">
      {unseen > 0 ? (
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void run(() => movementsSeenAction(caseId, lawsuit), words.seenSaid)}
        >
          {busy ? words.working : words.seen}
        </Button>
      ) : null}
      <Button
        size="sm"
        variant="text"
        disabled={busy}
        onClick={() => void run(() => courseNowAction(caseId, lawsuit), words.asked)}
      >
        {busy ? words.working : words.now}
      </Button>
      {said ? (
        <span className="text-text-primary text-sm" role="status">
          {said}
        </span>
      ) : null}
    </span>
  );
}

/** The lawyer's decision of the way after a decision (TB-068): one press per way, the recommended one filled. */
export function DecidePath({
  caseId,
  path,
  options,
  recommended,
  words,
}: {
  caseId: string;
  path: string;
  options: { option: string; label: string }[];
  recommended: string | null;
  words: { decided: string; working: string; failed: string; errors: Record<string, string> };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <span className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Button
            key={o.option}
            size="sm"
            variant={o.option === recommended ? "primary" : "outline"}
            disabled={busy}
            onClick={() =>
              void (async () => {
                setBusy(true);
                setSaid(null);
                const result = await pathAction(caseId, path, o.option).catch(() => ({ code: "failed" }));
                setBusy(false);
                if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
                setSaid(words.decided);
                start(() => router.refresh());
              })()
            }
          >
            {busy ? words.working : o.label}
          </Button>
        ))}
      </span>
      {said ? (
        <p className="text-text-primary m-0 text-sm" role="status">
          {said}
        </p>
      ) : null}
    </div>
  );
}
