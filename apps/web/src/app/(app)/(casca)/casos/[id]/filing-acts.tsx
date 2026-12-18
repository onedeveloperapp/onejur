"use client";

// The acts on a lawsuit's filing (parity TB-072, TB-079, TB-021): the package asked, or built again; and the court's
// receipt kept, its number checked by its digits and its court, the day never ahead of today, an earlier day only when
// the lawyer says the lawsuit was filed before the case was in OneJur; and, where the firm keeps the signature a
// person's, the package's files signed at the lawyer's asking (TB-113). What came of each act is said where the person
// acted; what was typed is kept when the server refuses.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { Switch } from "../../../../../ui/switch.tsx";
import { receiptAction, requestPackageAction, signPackageAction } from "../../prazos/actions.ts";

export interface FilingWords {
  request: string;
  rebuild: string;
  sign: string;
  signAsked: string;
  requested: string;
  receiptOpen: string;
  number: string;
  day: string;
  before: string;
  save: string;
  saved: string;
  working: string;
  back: string;
  failed: string;
  errors: Record<string, string>;
}

export function FilingActs({
  caseId,
  lawsuit,
  canRequest,
  rebuild,
  canReceipt,
  receiptFirst = false,
  signPackage,
  words,
}: {
  caseId: string;
  lawsuit: string;
  canRequest: boolean;
  /** The package whose files the reader may ask OneJur to sign now, if any. */
  signPackage?: string | null;
  rebuild: boolean;
  canReceipt: boolean;
  /** Filed by hand with the package ready: keeping the receipt is the act that comes next, first and filled. */
  receiptFirst?: boolean;
  words: FilingWords;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState("");
  const [day, setDay] = useState("");
  const [before, setBefore] = useState(false);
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
  return (
    <div className="flex flex-col gap-3">
      {!open ? (
        <span className="flex flex-wrap gap-2">
          {canReceipt && receiptFirst ? (
            <Button size="sm" disabled={busy} onClick={() => setOpen(true)}>
              {words.receiptOpen}
            </Button>
          ) : null}
          {canRequest ? (
            <Button
              size="sm"
              variant={rebuild ? "text" : "outline"}
              disabled={busy}
              onClick={() => void run(() => requestPackageAction(caseId, lawsuit), words.requested)}
            >
              {busy ? words.working : rebuild ? words.rebuild : words.request}
            </Button>
          ) : null}
          {signPackage ? (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => void run(() => signPackageAction(caseId, signPackage), words.signAsked)}
            >
              {busy ? words.working : words.sign}
            </Button>
          ) : null}
          {canReceipt && !receiptFirst ? (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setOpen(true)}>
              {words.receiptOpen}
            </Button>
          ) : null}
        </span>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <Field
              name={`numero-${lawsuit}`}
              label={words.number}
              inputMode="numeric"
              value={number}
              maxLength={30}
              onChange={(e) => setNumber(e.target.value)}
            />
            <Field
              name={`dia-${lawsuit}`}
              label={words.day}
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </div>
          <Switch
            name={`antes-${lawsuit}`}
            label={words.before}
            checked={before}
            onChange={(e) => setBefore(e.target.checked)}
          />
          <span className="flex flex-wrap gap-2">
            <Button
              disabled={busy || number.replace(/\D/gu, "").length !== 20 || !day}
              onClick={() =>
                void run(
                  () => receiptAction(caseId, { lawsuit, number, day, before }),
                  words.saved,
                  () => setOpen(false),
                )
              }
            >
              {busy ? words.working : words.save}
            </Button>
            <Button variant="text" disabled={busy} onClick={() => setOpen(false)}>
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
