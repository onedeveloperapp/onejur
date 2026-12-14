"use client";

// The acts on one deadline (parity TB-037, TB-038, TB-039, TB-046): confirm, on the rule's day by default, another day
// asking why; say it was done, or open it again; count it again, with the day the lawyer was intimated in the court's
// own system when that came first; cancel it, saying why. What came of each act is said where the person acted; what
// was typed is kept when the server refuses. A deadline of the previous system, never counted (TB-044), is not counted
// again.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { DeadlineStatus } from "../../../../domains/tribunais/index.ts";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { closeAction, confirmAction, recountAction } from "./actions.ts";

export interface DeadlineActsWords {
  confirm: string;
  confirmDay: string;
  confirmReason: string;
  confirmReasonHint: string;
  confirmed: string;
  done: string;
  doneSaved: string;
  reopen: string;
  reopened: string;
  cancel: string;
  cancelReason: string;
  cancelled: string;
  recount: string;
  recounting: string;
  portal: string;
  portalHint: string;
  working: string;
  back: string;
  failed: string;
  errors: Record<string, string>;
}

type Open = "none" | "confirm" | "cancel" | "recount";

export function DeadlineActs({
  deadline,
  status,
  ruleDay,
  publication,
  countable = true,
  canConfirm,
  words,
}: {
  deadline: string;
  status: DeadlineStatus;
  ruleDay: string | null;
  publication: boolean;
  /** Whether the rule counts it: a deadline of the previous system has no term to count. */
  countable?: boolean;
  canConfirm: boolean;
  words: DeadlineActsWords;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Open>(status === "to_confirm" && canConfirm ? "confirm" : "none");
  const [day, setDay] = useState(ruleDay ?? "");
  const [reason, setReason] = useState("");
  const [portal, setPortal] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const run = async (act: () => Promise<{ code: string | null }>, ok: string) => {
    setBusy(true);
    setSaid(null);
    const result = await act().catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    setOpen("none");
    setSaid(ok);
    start(() => router.refresh());
  };
  const confirmable = canConfirm && (status === "to_confirm" || status === "review");
  const other = Boolean(ruleDay) && day !== ruleDay;
  return (
    <div className="flex flex-col gap-3">
      {open === "confirm" && confirmable ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field
            name={`dia-${deadline}`}
            label={words.confirmDay}
            type="date"
            value={day}
            onChange={(event) => setDay(event.target.value)}
          />
          {other ? (
            <Field
              name={`motivo-${deadline}`}
              label={words.confirmReason}
              hint={words.confirmReasonHint}
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
            />
          ) : null}
          <Button
            disabled={busy || !day || (other && reason.trim().length < 4)}
            onClick={() =>
              void run(
                () => confirmAction(deadline, day, other ? reason : ""),
                words.confirmed.replace("{day}", day.split("-").reverse().join("/")),
              )
            }
          >
            {busy ? words.working : words.confirm}
          </Button>
        </div>
      ) : null}
      {open === "cancel" ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field
            name={`cancelar-${deadline}`}
            label={words.cancelReason}
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
          />
          <Button
            disabled={busy || reason.trim().length < 4}
            onClick={() => void run(() => closeAction(deadline, "cancel", reason), words.cancelled)}
          >
            {busy ? words.working : words.cancel}
          </Button>
          <Button variant="text" disabled={busy} onClick={() => setOpen("none")}>
            {words.back}
          </Button>
        </div>
      ) : null}
      {open === "recount" ? (
        <div className="flex flex-wrap items-end gap-3">
          {publication ? (
            <Field
              name={`portal-${deadline}`}
              label={words.portal}
              hint={words.portalHint}
              type="date"
              value={portal}
              onChange={(event) => setPortal(event.target.value)}
            />
          ) : null}
          <Button
            disabled={busy}
            onClick={() => void run(() => recountAction(deadline, portal || null), words.recounting)}
          >
            {busy ? words.working : words.recount}
          </Button>
          <Button variant="text" disabled={busy} onClick={() => setOpen("none")}>
            {words.back}
          </Button>
        </div>
      ) : null}
      {open === "none" ? (
        <span className="flex flex-wrap gap-2">
          {confirmable ? (
            <Button size="sm" disabled={busy} onClick={() => setOpen("confirm")}>
              {words.confirm}
            </Button>
          ) : null}
          {status === "open" ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void run(() => closeAction(deadline, "done", ""), words.doneSaved)}
            >
              {words.done}
            </Button>
          ) : null}
          {status === "done" ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void run(() => closeAction(deadline, "reopen", ""), words.reopened)}
            >
              {words.reopen}
            </Button>
          ) : null}
          {status !== "done" && status !== "cancelled" ? (
            <>
              {countable ? (
                <Button size="sm" variant="text" disabled={busy} onClick={() => setOpen("recount")}>
                  {words.recount}
                </Button>
              ) : null}
              <Button size="sm" variant="text" disabled={busy} onClick={() => setOpen("cancel")}>
                {words.cancel}
              </Button>
            </>
          ) : null}
        </span>
      ) : null}
      {said ? (
        <p className="text-text-primary m-0 text-sm" role="status">
          {said}
        </p>
      ) : null}
    </div>
  );
}
