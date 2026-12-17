"use client";

// The acts on one deadline (parity TB-037, TB-038, TB-039, TB-046): confirm, on the rule's day by default, another day
// asking why; say it was done, confirmed in front of the person while its fatal day has not passed (the day and the
// case said), or open it again; count it again, with the day the lawyer was intimated in the court's own system when
// that came first; cancel it, saying why, from the deadline's "⋯". Each act says its own word while it works. What came
// of each act is said where the person acted and, on a page that keeps it (/prazos), above the list, where it stays
// once the deadline moved to another view, with "Desfazer" for one said done; what was typed is kept when the server
// refuses. A deadline of the previous system, never counted (TB-044), is not counted again.
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import type { DeadlineStatus } from "../../../../domains/tribunais/index.ts";
import { ActsMenu, ConfirmButton, type ActsWords, type MenuAct } from "../../../../ui/acts-menu.tsx";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { clock } from "../../../../ui/time.ts";
import { closeAction, confirmAction, recountAction } from "./actions.ts";
import { useDeadlineOutcome } from "./outcome.tsx";

type Act = "confirm" | "done" | "reopen" | "recount" | "cancel";

export interface DeadlineActsWords {
  confirm: string;
  confirmDay: string;
  confirmReason: string;
  confirmReasonHint: string;
  confirmed: string;
  done: string;
  doneSaved: string;
  /** The question before a deadline whose fatal day has not passed is said done. */
  doneAsk: string;
  /** "{title} do caso {number}, prazo fatal em {day}. …" */
  doneLine: string;
  reopen: string;
  reopened: string;
  cancel: string;
  cancelReason: string;
  cancelled: string;
  cancelAsk: string;
  cancelLine: string;
  recount: string;
  recounting: string;
  portal: string;
  portalHint: string;
  /** What the page says above the list: "{title}, caso {number}: …", with {time} and {day} where the act has them. */
  said: { done: string; confirmed: string; recount: string; cancelled: string; reopened: string };
  /** The word each act says while it works. */
  busy: Record<Act, string>;
  more: string;
  back: string;
  failed: string;
  errors: Record<string, string>;
}

type Open = "none" | "confirm" | "recount";

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{([a-z]+)\}/gu, (whole, name: string) => values[name] ?? whole);

export function DeadlineActs({
  deadline,
  status,
  ruleDay,
  publication,
  countable = true,
  canConfirm,
  title = "",
  caseNumber = null,
  fatalDay = null,
  past = false,
  menuIcon = null,
  words,
}: {
  deadline: string;
  status: DeadlineStatus;
  ruleDay: string | null;
  publication: boolean;
  /** Whether the rule counts it: a deadline of the previous system has no term to count. */
  countable?: boolean;
  canConfirm: boolean;
  /** The deadline's name and case, said in the outcome above the list and in the question before "Cumprido". */
  title?: string;
  caseNumber?: number | null;
  /** The fatal day as a person reads it, and whether it has passed: "Cumprido" asks first only while it has not. */
  fatalDay?: string | null;
  past?: boolean;
  /** The "⋯", drawn on the server; with none, the rare act is a quiet button of its own. */
  menuIcon?: ReactNode;
  words: DeadlineActsWords;
}) {
  const router = useRouter();
  const tell = useDeadlineOutcome();
  const [open, setOpen] = useState<Open>(status === "to_confirm" && canConfirm ? "confirm" : "none");
  const [day, setDay] = useState(ruleDay ?? "");
  const [reason, setReason] = useState("");
  const [portal, setPortal] = useState("");
  const [busy, setBusy] = useState<Act | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const named = { title, number: caseNumber === null ? "" : String(caseNumber) };
  const aboveList = (key: keyof DeadlineActsWords["said"], values: Record<string, string> = {}) =>
    tell ? fill(words.said[key], { ...named, time: clock(new Date()), ...values }) : null;
  /** Says what came of an act: above the list where the page keeps it, else in the row. */
  const report = (ok: string, above: string | null, undo?: string) => {
    if (above && tell) {
      tell({ said: above, undo });
      setSaid(null);
    } else setSaid(ok);
    start(() => router.refresh());
  };
  const run = async (
    which: Act,
    act: () => Promise<{ code: string | null }>,
    ok: string,
    above: string | null,
    undo?: string,
  ) => {
    setBusy(which);
    setSaid(null);
    const result = await act().catch(() => ({ code: "failed" }));
    setBusy(null);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    setOpen("none");
    report(ok, above, undo);
  };
  const label = (which: Act, idle: string) => (busy === which ? words.busy[which] : idle);
  const confirmable = canConfirm && (status === "to_confirm" || status === "review");
  const other = Boolean(ruleDay) && day !== ruleDay;
  const dialogWords = (act: Act, confirm: string): ActsWords => ({
    back: words.back,
    confirm,
    save: confirm,
    working: words.busy[act],
    failed: words.failed,
    errors: words.errors,
  });
  const cancelAct: MenuAct | null =
    status !== "done" && status !== "cancelled"
      ? {
          key: "cancelar",
          label: words.cancel,
          title: words.cancelAsk,
          line: fill(words.cancelLine, named),
          confirm: words.cancel,
          note: { label: words.cancelReason, minLength: 4, maxLength: 500 },
          run: async (_value?: string, note?: string) => {
            const result = await closeAction(deadline, "cancel", note ?? "").catch(() => ({ code: "failed" }));
            if (!result.code) report(words.cancelled, aboveList("cancelled"));
            return result;
          },
        }
      : null;
  const doneAct: MenuAct = {
    key: "cumprido",
    label: words.done,
    title: words.doneAsk,
    line: fill(words.doneLine, { ...named, day: fatalDay ?? "" }),
    confirm: words.done,
    run: async () => {
      const result = await closeAction(deadline, "done", "").catch(() => ({ code: "failed" }));
      if (!result.code) report(words.doneSaved, aboveList("done"), deadline);
      return result;
    },
  };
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
            disabled={busy !== null || !day || (other && reason.trim().length < 4)}
            onClick={() => {
              const shown = day.split("-").reverse().join("/");
              void run(
                "confirm",
                () => confirmAction(deadline, day, other ? reason : ""),
                words.confirmed.replace("{day}", shown),
                aboveList("confirmed", { day: shown }),
              );
            }}
          >
            {label("confirm", words.confirm)}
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
            disabled={busy !== null}
            onClick={() =>
              void run("recount", () => recountAction(deadline, portal || null), words.recounting, aboveList("recount"))
            }
          >
            {label("recount", words.recount)}
          </Button>
          <Button variant="text" disabled={busy !== null} onClick={() => setOpen("none")}>
            {words.back}
          </Button>
        </div>
      ) : null}
      {open === "none" ? (
        <span className="flex flex-wrap items-center gap-2">
          {confirmable ? (
            <Button size="sm" disabled={busy !== null} onClick={() => setOpen("confirm")}>
              {words.confirm}
            </Button>
          ) : null}
          {status === "open" && !past ? (
            <ConfirmButton act={doneAct} words={dialogWords("done", words.done)} />
          ) : status === "open" ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() =>
                void run("done", () => closeAction(deadline, "done", ""), words.doneSaved, aboveList("done"), deadline)
              }
            >
              {label("done", words.done)}
            </Button>
          ) : null}
          {status === "done" ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() =>
                void run("reopen", () => closeAction(deadline, "reopen", ""), words.reopened, aboveList("reopened"))
              }
            >
              {label("reopen", words.reopen)}
            </Button>
          ) : null}
          {status !== "done" && status !== "cancelled" && countable ? (
            <Button size="sm" variant="text" disabled={busy !== null} onClick={() => setOpen("recount")}>
              {words.recount}
            </Button>
          ) : null}
          {cancelAct ? (
            menuIcon ? (
              <span className="ml-auto">
                <ActsMenu
                  label={words.more}
                  icon={menuIcon}
                  acts={[cancelAct]}
                  words={dialogWords("cancel", words.cancel)}
                />
              </span>
            ) : (
              <ConfirmButton act={cancelAct} variant="text" words={dialogWords("cancel", words.cancel)} />
            )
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
