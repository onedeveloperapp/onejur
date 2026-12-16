"use client";

// The channel of a cost of marketing (parity MK-037, MK-038): what OneJur proposed and why, beside the cost, confirmed
// in one press or changed to another of the three channels (Anúncio, Procura direta, Geral); a cost with a channel
// says who gave it and when, and may be changed. The panel of Resultados por canal lists those that wait first and
// confirms OneJur's proposals together; a bill's own page draws the same choice. Nothing is decided here: the server
// gives every text already said and each act goes to the database, which says who may give a channel.
import { XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { cn } from "../../../ui/cn.ts";
import { Drawer } from "../../../ui/drawer.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { InfoHint } from "../../../ui/info-hint.tsx";
import { type CostKey, costKey as keyOf, type GivenHere, panelLists } from "./cost-panel.ts";

export type CostChannelKey = "ads" | "organic" | "general";
const CHANNELS: readonly CostChannelKey[] = ["ads", "organic", "general"];

/** One cost as the server said it. */
export interface CostChoiceItem {
  kind: "bill" | "entry";
  id: string;
  /** Its row of channels, which "Confirmar todos" confirms; null while OneJur has not looked at it. */
  row: string | null;
  title: string;
  line: string;
  amount: string;
  /** How OneJur came to its proposal, or why it has none. */
  why: string | null;
  proposed: CostChannelKey | null;
  channel: CostChannelKey | null;
  /** Who gave the channel and when, once it has one. */
  done: string | null;
}

export interface CostChannelSet {
  kind: "bill" | "entry";
  id: string;
  channel: CostChannelKey;
}

type Words = Record<string, string>;

const say = (words: Words, key: string, values?: Record<string, string | number>) =>
  values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");

const refusalOf = (words: Words, code: string) =>
  words[`cost.error.${code}`] ?? words[`error.${code}`] ?? say(words, "error.failed");

/** The channel of one cost: confirm what OneJur proposed, or give another. */
export function CostChannelChoice({
  item,
  names,
  may,
  set,
  onGiven,
  words,
}: {
  item: CostChoiceItem;
  /** The three channels' names. */
  names: Record<CostChannelKey, string>;
  /** Whether this person gives channels here (who enters in the books, never in a support visit). */
  may: boolean;
  set: (input: CostChannelSet) => Promise<{ code: string | null }>;
  /** Told once the channel is saved, so a list around it stops counting the cost as waiting. */
  onGiven?: (channel: CostChannelKey) => void;
  words: Words;
}) {
  const router = useRouter();
  const [choosing, setChoosing] = useState(!item.proposed && !item.channel);
  const [said, setSaid] = useState<{ text: string; failed: boolean } | null>(null);
  // The channel given here, until the server's read says it (a cost of an earlier month leaves the panel's lists).
  const [given, setGiven] = useState<CostChannelKey | null>(null);
  const [pending, start] = useTransition();
  const channel = item.channel ?? given;

  const give = (channel: CostChannelKey) =>
    start(async () => {
      setSaid(null);
      const result = await set({ kind: item.kind, id: item.id, channel }).catch(() => ({ code: "failed" }));
      if (result.code) {
        setSaid({ text: refusalOf(words, result.code), failed: true });
        return;
      }
      setChoosing(false);
      setGiven(channel);
      onGiven?.(channel);
      setSaid({ text: say(words, "cost.saved", { who: item.title, channel: names[channel] }), failed: false });
      router.refresh();
    });

  const options = (
    <div role="group" aria-label={say(words, "cost.choose")} className="flex flex-wrap gap-2">
      {CHANNELS.map((one) => (
        <Button
          key={one}
          size="sm"
          variant="outline"
          disabled={pending}
          aria-pressed={channel === one}
          className={cn(channel === one ? "border-primary" : null)}
          onClick={() => give(one)}
        >
          {names[one]}
        </Button>
      ))}
    </div>
  );

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {channel ? (
        item.done ? (
          <p className="text-text-secondary-dark m-0 flex items-center gap-2 text-sm">
            <span aria-hidden className="bg-success size-2 shrink-0 rounded-full" />
            <span className="min-w-0">{item.done}</span>
          </p>
        ) : null
      ) : item.why ? (
        <p className="bg-grey-25 text-text-primary m-0 rounded-md px-3 py-2 text-sm">{item.why}</p>
      ) : null}
      {may ? (
        channel ? (
          choosing ? (
            options
          ) : (
            <Button
              size="sm"
              variant="text"
              className="self-start"
              disabled={pending}
              onClick={() => setChoosing(true)}
            >
              {say(words, "cost.change")}
            </Button>
          )
        ) : item.proposed ? (
          <>
            <span className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => give(item.proposed as CostChannelKey)}
              >
                {say(words, "cost.confirm", { channel: names[item.proposed] })}
              </Button>
              {choosing ? null : (
                <Button size="sm" variant="text" disabled={pending} onClick={() => setChoosing(true)}>
                  {say(words, "cost.other")}
                </Button>
              )}
            </span>
            {choosing ? options : null}
          </>
        ) : (
          options
        )
      ) : null}
      {pending ? (
        <p role="status" className="text-text-muted m-0 text-sm">
          {say(words, "cost.saving")}
        </p>
      ) : said ? (
        <p
          role={said.failed ? "alert" : "status"}
          className="text-text-primary m-0 flex items-center gap-2 text-sm font-semibold"
        >
          <span aria-hidden className={cn("size-2 shrink-0 rounded-full", said.failed ? "bg-error" : "bg-success")} />
          {said.text}
        </p>
      ) : null}
    </div>
  );
}

function CostRow({
  item,
  names,
  may,
  set,
  onGiven,
  words,
}: {
  item: CostChoiceItem;
  names: Record<CostChannelKey, string>;
  may: boolean;
  set: (input: CostChannelSet) => Promise<{ code: string | null }>;
  onGiven: (channel: CostChannelKey) => void;
  words: Words;
}) {
  return (
    <li className="border-grey-100 flex flex-col gap-2 border-t py-4 first:border-t-0 first:pt-0">
      <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="text-text-primary min-w-0 font-semibold [overflow-wrap:anywhere]">{item.title}</span>
        <span className="text-text-primary-dark font-bold whitespace-nowrap tabular-nums">{item.amount}</span>
      </span>
      {item.line ? <span className="text-text-muted -mt-1 text-xs">{item.line}</span> : null}
      <CostChannelChoice item={item} names={names} may={may} set={set} onGiven={onGiven} words={words} />
    </li>
  );
}

/** The costs of marketing and their channels, opened by the address (?custos=1) over Resultados por canal. */
export function CostChannelsPanel({
  head,
  note,
  waiting,
  more,
  done,
  names,
  may,
  closeHref,
  set,
  confirm,
  words,
}: {
  /** "Últimos 3 meses: R$ 1.900,00 pagos na categoria Marketing". */
  head: string;
  /** Why this person only reads, when they do. */
  note: string | null;
  waiting: CostChoiceItem[];
  /** How many more wait beyond the list, already said. */
  more: string | null;
  done: CostChoiceItem[];
  names: Record<CostChannelKey, string>;
  may: boolean;
  closeHref: string;
  set: (input: CostChannelSet) => Promise<{ code: string | null }>;
  confirm: (rows: string[]) => Promise<{ code: string | null; count?: number }>;
  words: Words;
}) {
  const router = useRouter();
  const [said, setSaid] = useState<{ text: string; failed: boolean } | null>(null);
  const [pending, start] = useTransition();
  // The costs the panel opened with keep their place while it is open: one given its channel says so where it was,
  // never jumping to the other list under the person's hand; and what the panel gave counts as given (`panelLists`).
  const [opened] = useState(() => waiting);
  const [given, setGiven] = useState<ReadonlyMap<CostKey, GivenHere>>(() => new Map());
  const give = (entries: readonly (readonly [CostKey, CostChannelKey])[], all: boolean) =>
    setGiven((was) => {
      const next = new Map(was);
      for (const [key, channel] of entries) next.set(key, { channel, all });
      return next;
    });
  const {
    waiting: shownWaiting,
    done: shownDone,
    open,
    proposed,
  } = panelLists({
    opened,
    waiting,
    done,
    given,
    confirmedNow: (channel) => say(words, "cost.done.proposed_now", { channel: names[channel] }),
  });
  const rows = proposed.map((item) => item.row as string);

  const confirmAll = () =>
    start(async () => {
      setSaid(null);
      const result = await confirm(rows).catch(() => ({ code: "failed", count: 0 }));
      if (result.code) {
        setSaid({ text: refusalOf(words, result.code), failed: true });
        return;
      }
      give(
        proposed.map((item) => [keyOf(item), item.proposed as CostChannelKey] as const),
        true,
      );
      const count = result.count ?? 0;
      setSaid({
        text: count === 1 ? say(words, "cost.panel.confirmed_one") : say(words, "cost.panel.confirmed", { count }),
        failed: false,
      });
      router.refresh();
    });

  return (
    <Drawer
      title={say(words, "cost.panel.title")}
      closeLabel={say(words, "cost.panel.close")}
      closeIcon={<XIcon size={22} aria-hidden />}
      onClose={() => router.push(closeHref, { scroll: false })}
      footer={
        may && rows.length > 1 ? (
          <div className="flex flex-col gap-2">
            {said ? (
              <p
                role={said.failed ? "alert" : "status"}
                className="text-text-primary m-0 flex items-center gap-2 text-sm font-semibold"
              >
                <span
                  aria-hidden
                  className={cn("size-2 shrink-0 rounded-full", said.failed ? "bg-error" : "bg-success")}
                />
                {said.text}
              </p>
            ) : null}
            <span>
              <Button disabled={pending} onClick={confirmAll}>
                {pending
                  ? say(words, "cost.panel.confirming")
                  : say(words, "cost.panel.confirm_all", { count: rows.length })}
              </Button>
            </span>
          </div>
        ) : said ? (
          <p role="status" className="text-text-primary m-0 text-sm font-semibold">
            {said.text}
          </p>
        ) : undefined
      }
    >
      <p className="text-text-primary-dark m-0 text-base font-semibold">{head}</p>
      <p className="text-text-secondary-dark m-0 text-sm">{say(words, "cost.panel.law")}</p>
      {note ? <p className="text-text-secondary-dark m-0 text-sm">{note}</p> : null}

      <section className="flex flex-col gap-3">
        <span className="flex items-center gap-2">
          <h3 className="text-text-primary m-0 text-base font-bold">{say(words, "cost.panel.waiting")}</h3>
          <InfoHint
            text={say(words, "cost.panel.waiting_hint")}
            openLabel={say(words, "info.open_card")}
            closeLabel={say(words, "info.close")}
          />
        </span>
        {open.length === 0 ? (
          <p className="bg-success-tint text-text-primary m-0 rounded-md px-3.5 py-3 text-sm">
            {say(words, "cost.panel.none_waiting")}
          </p>
        ) : null}
        {shownWaiting.length > 0 ? (
          <ul className="m-0 flex list-none flex-col p-0">
            {shownWaiting.map((item) => (
              <CostRow
                key={keyOf(item)}
                item={item}
                names={names}
                may={may}
                set={set}
                onGiven={(channel) => give([[keyOf(item), channel]], false)}
                words={words}
              />
            ))}
          </ul>
        ) : null}
        {more ? <p className="text-text-muted m-0 text-sm">{more}</p> : null}
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-text-primary m-0 text-base font-bold">{say(words, "cost.panel.done")}</h3>
        {shownDone.length === 0 ? (
          <p className="text-text-muted m-0 text-sm">{say(words, "cost.panel.none_done")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {shownDone.map((item) => (
              <CostRow
                key={keyOf(item)}
                item={item}
                names={names}
                may={may}
                set={set}
                onGiven={(channel) => give([[keyOf(item), channel]], false)}
                words={words}
              />
            ))}
          </ul>
        )}
      </section>
    </Drawer>
  );
}
