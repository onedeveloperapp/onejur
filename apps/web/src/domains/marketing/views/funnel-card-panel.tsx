"use client";

// A card's panel (parity MK-004, MK-005; the canvas "Funil, antes e depois", 2026-12-04), opened by the address
// (?cartao=): first what it still asks of a person (OneJur's suggestion to take or leave, a move OneJur read to undo,
// each with the words it read and that OneJur may err), then its facts under their names, its value given or changed
// in place, the conversation's tasks, what happened to it, and at its foot the conversation, the case and "Marcar como
// perdido". Nothing typed is lost: a value written and not saved stays until the person saves it or lets it go.
import { XIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, ButtonLink } from "../../../ui/button.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { cardName } from "./funnel-board.tsx";
import { LoseDialog, type LoseAct } from "./funnel-lose.tsx";
import { lineWords, remarketingLine } from "./remarketing.ts";
import { useAfterRead } from "./use-after-read.ts";
import { centsOf, reais, valueText } from "./funnel.ts";
import type { FunnelCardRead, FunnelEvent } from "./types.ts";

type Settled = { code: string | null };

export interface FunnelPanelActions {
  lose: LoseAct;
  undo: (card: string) => Promise<Settled>;
  answer: (card: string, accept: boolean) => Promise<Settled>;
  value: (card: string, cents: number | null) => Promise<Settled>;
  /** A card's remarketing stopped for this silence, started again, or its loss for the silence undone (MK-018). */
  stopRemarketing: (card: string) => Promise<Settled>;
  restartRemarketing: (card: string) => Promise<Settled>;
  undoRemarketing: (card: string) => Promise<Settled>;
}

/** A task of the card's conversation, as the panel lists it (the Tasks of F11 keep it). */
export interface FunnelPanelTask {
  id: string;
  title: string;
  /** Whose it is: a person's name, OneJur's, or nobody's yet. */
  owner: string;
  href: string;
}

const WHEN = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});
const DAY = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" });

/** One line of the card's history, in words; null for a step another line already says. */
export function eventText(
  event: FunnelEvent,
  names: Readonly<Record<string, string>>,
  words: Readonly<Record<string, string>>,
): string | null {
  const who = event.by_one ? (words["event.one"] ?? "") : (event.by ?? words["event.someone"] ?? "");
  const detail = event.detail;
  const name = (key: string) => {
    const id = detail[key];
    return typeof id === "string" ? (names[id] ?? "") : "";
  };
  const say = (key: string, values: Record<string, string | number> = {}) =>
    fillTemplate(words[key] ?? "", { who, ...values });
  switch (event.kind) {
    case "funnel.opened":
      return say("event.opened", { stage: name("stage") });
    case "funnel.moved": {
      const how = typeof detail.how === "string" ? detail.how : "person";
      // A lost card brought back says so in its own line.
      if (how === "reopen") return null;
      const key = how === "person" ? "event.moved" : `event.moved_${how}`;
      return say(words[key] ? key : "event.moved", { from: name("from"), to: name("to") });
    }
    case "funnel.won":
      return say("event.won");
    case "funnel.lost":
      return say(
        detail.by === "remarketing" ? "event.lost_silence" : event.by_one ? "event.lost_record" : "event.lost",
        { reason: typeof detail.reason === "string" ? detail.reason : "" },
      );
    case "funnel.reopened":
      return detail.by === "remarketing" ? say("event.reopened_silence") : say("event.reopened", { to: name("to") });
    case "remarketing.sent":
      return say("event.remarketing_sent", {
        step: typeof detail.step === "number" ? detail.step : 1,
        total: typeof detail.total === "number" ? detail.total : 1,
      });
    case "remarketing.stopped":
      return say("event.remarketing_stopped");
    case "remarketing.restarted":
      return say("event.remarketing_restarted");
    case "remarketing.undone":
      return say("event.remarketing_undone");
    case "funnel.value":
      return typeof detail.cents === "number"
        ? say("event.value", { value: reais(detail.cents) })
        : say("event.value_removed");
    case "funnel.suggested":
      return say("event.suggested", { to: name("to") });
    case "funnel.dismissed":
      return say("event.dismissed");
    default:
      return null;
  }
}

export function FunnelCardPanel({
  read,
  tasks,
  closeHref,
  actions,
  words,
  now,
}: {
  read: FunnelCardRead;
  /** The tasks of the card's conversation, or null when it has none to show. */
  tasks: readonly FunnelPanelTask[] | null;
  /** Where closing goes: the same board without the card. */
  closeHref: string;
  actions: FunnelPanelActions;
  words: Record<string, string>;
  /** The moment the page was read, so the server and the browser say a remarketing's day alike. */
  now: string;
}) {
  const router = useRouter();
  const card = read.card;
  const name = cardName(card, words);
  const may = read.may.move;
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");
  const refusal = (code: string) => words[`error.${code}`] ?? w("error.failed");
  const stageName = (id: string | null | undefined) => (id ? (read.names[id] ?? "") : "");

  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(valueText(card.value_cents));
  const [valueError, setValueError] = useState<string | null>(null);
  const [losing, setLosing] = useState(false);
  const { after, waiting } = useAfterRead(read);
  const busy = pending || waiting;

  const run = (work: () => Promise<Settled>, done: string, then?: () => void) =>
    start(async () => {
      const result = await work().catch(() => ({ code: "failed" }));
      if (result.code) {
        setSaid({ text: refusal(result.code), error: true });
        return;
      }
      after(() => {
        setSaid({ text: done, error: false });
        then?.();
      });
    });

  const saveValue = () => {
    const cents = centsOf(value);
    if (cents === undefined || (cents !== null && cents > 100_000_000_000)) {
      setValueError(w("error.value_invalid"));
      return;
    }
    run(
      () => actions.value(card.id, cents),
      cents === null ? w("done.value_removed", { name }) : w("done.value", { name }),
      () => setEditing(false),
    );
  };

  const close = () => router.push(closeHref, { scroll: false });
  const state =
    card.outcome === "won" ? w("column.won") : card.outcome === "lost" ? w("column.lost") : stageName(card.stage_id);
  const suggested = card.outcome === null ? card.suggested : null;
  const readMove = card.outcome === null && card.moved?.undoable ? card.moved : null;
  const lines = read.events
    .map((event, index) => ({ event, index, text: eventText(event, read.names, words) }))
    .filter((line): line is { event: FunnelEvent; index: number; text: string } => line.text !== null);
  const withWho = card.with_one ? w("card.with_one") : card.with;
  const followup = card.followup;
  const remarketing = lineWords(remarketingLine(followup, new Date(now), true), (key, values) =>
    fillTemplate(words[key] ?? "", values ?? {}),
  );
  const mayStop = may && Boolean(followup?.stoppable);
  const mayRestart =
    may && Boolean(followup?.restartable) && (followup?.state === "stopped" || followup?.state === "kept");
  const mayUndoLoss = may && Boolean(followup?.undoable);

  const facts: { label: string; value: string }[] = [
    { label: w("fact.area"), value: read.area?.name ?? "" },
    { label: w("fact.stage"), value: state },
    ...(card.case_type ? [{ label: w("fact.kind"), value: card.case_type }] : []),
    {
      label: w("fact.origin"),
      value: card.origin_detail
        ? w("fact.origin_detail", { origin: w(`origin.${card.origin}`), detail: card.origin_detail })
        : w(`origin.${card.origin}`),
    },
    { label: w("fact.since"), value: DAY.format(new Date(card.opened_at)) },
    ...(withWho ? [{ label: w("fact.with"), value: withWho }] : []),
    { label: w("fact.alone"), value: card.alone ? w("fact.alone_yes") : w("fact.alone_no") },
    ...(card.outcome === "lost" && card.lost_reason ? [{ label: w("fact.lost"), value: card.lost_reason }] : []),
  ].filter((fact) => fact.value !== "");

  return (
    <Drawer
      title={name}
      closeLabel={w("panel.close")}
      closeIcon={<XIcon size={22} aria-hidden />}
      onClose={close}
      footer={
        <div className="flex flex-wrap items-center gap-2">
          {card.conversation_id ? (
            <ButtonLink href={`/atendimento?c=${card.conversation_id}`} variant="outline" size="sm">
              {w("panel.conversation")}
            </ButtonLink>
          ) : null}
          {card.case_id && card.case_number ? (
            <ButtonLink href={`/casos/${card.case_id}`} variant="outline" size="sm">
              {w("panel.case", { number: card.case_number })}
            </ButtonLink>
          ) : null}
          {may && card.outcome !== "won" ? (
            <Button variant="text" size="sm" className="ml-auto" disabled={busy} onClick={() => setLosing(true)}>
              {card.outcome === "lost" ? w("panel.reason_change") : w("panel.lose")}
            </Button>
          ) : null}
        </div>
      }
    >
      {said ? (
        <p
          role="status"
          className={`flex items-center gap-2 text-sm ${said.error ? "text-text-primary font-semibold" : "text-text-secondary-dark"}`}
        >
          {said.error ? <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" /> : null}
          {said.text}
        </p>
      ) : null}

      {suggested ? (
        <section className="border-primary/30 bg-primary-tint flex flex-col gap-2 rounded-xl border p-4">
          <p className="text-text-primary text-sm font-bold">
            {w("panel.suggested", { stage: stageName(suggested.stage_id) })}
          </p>
          {suggested.excerpt ? (
            <blockquote className="text-text-secondary-dark border-primary/40 border-l-2 pl-3 text-sm">
              {fillTemplate(words["event.excerpt"] ?? "", { excerpt: suggested.excerpt })}
            </blockquote>
          ) : null}
          <p className="text-text-muted text-xs">{w("panel.may_err")}</p>
          {may ? (
            <span className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={busy}
                onClick={() =>
                  run(
                    () => actions.answer(card.id, true),
                    w("done.moved", { name, stage: stageName(suggested.stage_id) }),
                  )
                }
              >
                {w("card.accept")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => run(() => actions.answer(card.id, false), w("done.dismissed", { name }))}
              >
                {w("card.dismiss")}
              </Button>
            </span>
          ) : null}
        </section>
      ) : null}

      {!suggested && readMove ? (
        <section className="border-grey-100 flex flex-col gap-2 rounded-xl border p-4">
          <p className="text-text-primary text-sm font-semibold">
            {w("card.read", { excerpt: (readMove.excerpt ?? "").replace(/\s+/gu, " ").trim() })}
          </p>
          <p className="text-text-muted text-xs">{w("panel.may_err")}</p>
          {may ? (
            <span>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  run(() => actions.undo(card.id), w("done.undone", { name, stage: stageName(readMove.from) }))
                }
              >
                {w("panel.undo")}
              </Button>
            </span>
          ) : null}
        </section>
      ) : null}

      {remarketing ? (
        <section className="border-grey-100 flex flex-col gap-2 rounded-xl border p-4">
          <h3 className="text-text-primary text-sm font-bold">{w("panel.remarketing")}</h3>
          <p className="text-text-secondary-dark text-sm">{remarketing}</p>
          {mayStop || mayRestart || mayUndoLoss ? (
            <span className="flex flex-wrap gap-2">
              {mayUndoLoss ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => run(() => actions.undoRemarketing(card.id), w("act.undone", { name }))}
                >
                  {w("act.undo")}
                </Button>
              ) : null}
              {mayStop ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => run(() => actions.stopRemarketing(card.id), w("act.stopped", { name }))}
                >
                  {w("act.stop")}
                </Button>
              ) : null}
              {mayRestart ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => run(() => actions.restartRemarketing(card.id), w("act.restarted", { name }))}
                >
                  {w("act.restart")}
                </Button>
              ) : null}
            </span>
          ) : null}
        </section>
      ) : null}

      <dl className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        {facts.map((fact) => (
          <div key={fact.label} className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-text-muted text-xs font-semibold">{fact.label}</dt>
            <dd className="text-text-primary text-sm break-words">{fact.value}</dd>
          </div>
        ))}
        <div className="flex min-w-0 flex-col gap-0.5 sm:col-span-2">
          <dt className="text-text-muted text-xs font-semibold">{w("fact.value")}</dt>
          {editing ? (
            <dd className="flex flex-col gap-2">
              <Field
                name="valor"
                label={w("value.label")}
                hint={w("value.hint")}
                inputMode="decimal"
                autoComplete="off"
                maxLength={20}
                value={value}
                error={valueError}
                onChange={(event) => {
                  setValue(event.target.value);
                  setValueError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    saveValue();
                  }
                }}
              />
              <span className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busy} onClick={saveValue}>
                  {w("value.save")}
                </Button>
                <Button
                  size="sm"
                  variant="text"
                  disabled={busy}
                  onClick={() => {
                    setEditing(false);
                    setValue(valueText(card.value_cents));
                    setValueError(null);
                  }}
                >
                  {w("value.cancel")}
                </Button>
              </span>
            </dd>
          ) : (
            <dd className="text-text-primary flex flex-wrap items-center gap-x-3 text-sm">
              <span className={card.value_cents === null ? "text-text-muted" : "font-semibold tabular-nums"}>
                {card.value_cents === null ? w("fact.value_none") : reais(card.value_cents)}
              </span>
              {may && card.outcome !== "won" ? (
                <Button size="sm" variant="text" onClick={() => setEditing(true)}>
                  {card.value_cents === null ? w("value.set") : w("value.change")}
                </Button>
              ) : null}
            </dd>
          )}
        </div>
      </dl>

      {tasks && tasks.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-text-primary text-sm font-bold">{w("panel.tasks")}</h3>
          <ul className="m-0 flex list-none flex-col p-0">
            {tasks.map((task) => (
              <li
                key={task.id}
                className="border-grey-100 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t py-2 first:border-t-0"
              >
                <Link href={task.href} className="text-text-primary text-sm font-semibold">
                  {task.title}
                </Link>
                <span className="text-text-muted text-xs">{task.owner}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <h3 className="text-text-primary text-sm font-bold">{w("history.title")}</h3>
        {lines.length === 0 ? (
          <p className="text-text-muted text-sm">{w("history.none")}</p>
        ) : (
          <ol className="border-grey-100 m-0 flex list-none flex-col gap-3 border-l p-0 pl-4">
            {lines.map(({ event, index, text }) => {
              const excerpt =
                (event.kind === "funnel.moved" || event.kind === "funnel.suggested") &&
                typeof event.detail.excerpt === "string"
                  ? event.detail.excerpt
                  : null;
              return (
                <li key={`${event.at}-${index}`} className="relative flex flex-col gap-0.5">
                  <span
                    aria-hidden
                    className={`absolute top-1.5 -left-[1.3rem] size-2.5 rounded-full ${event.by_one ? "bg-primary" : "bg-grey-400"}`}
                  />
                  <span className="text-text-primary text-sm">{text}</span>
                  {excerpt ? (
                    <span className="text-text-secondary-dark text-sm">
                      {fillTemplate(words["event.excerpt"] ?? "", { excerpt })}
                    </span>
                  ) : null}
                  <time dateTime={event.at} className="text-text-muted text-xs tabular-nums">
                    {WHEN.format(new Date(event.at))}
                  </time>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <LoseDialog
        card={losing ? card.id : null}
        name={name}
        reasons={read.reasons}
        firmReasons={read.firm_reasons}
        again={card.outcome === "lost"}
        lose={actions.lose}
        onDone={(lost) => {
          setLosing(false);
          if (lost) {
            const text = card.outcome === "lost" ? w("done.reason", { name }) : w("done.lost", { name });
            after(() => setSaid({ text, error: false }));
          }
        }}
        words={words}
      />
    </Drawer>
  );
}
