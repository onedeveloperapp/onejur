"use client";

// The Funil's board (parity MK-001, MK-004; the canvas "Funil, antes e depois", 2026-12-04): the kit's Board with the
// area's stages and the two fixed columns, "Caso aberto" (never takes a card by hand) and "Perdido" (a card dropped
// there asks why first). Three cards a column and the rest one click away; each card its name, its value, its origin
// and the one line of where it stands, and what it asks of a person in place: OneJur's suggestion to take or leave, a
// move OneJur read to undo, the value of a card past the first stage. A card opens its panel by the address.
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Board, type BoardCard, type BoardWords } from "../../../ui/board.tsx";
import { Button } from "../../../ui/button.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import {
  cardAct,
  cardLine,
  COLUMN_SHOWN,
  columnOf,
  funnelHref,
  LOST_COLUMN,
  reais,
  WON_COLUMN,
  type CardLine,
  type FunnelAddress,
} from "./funnel.ts";
import { LoseDialog, type LoseAct } from "./funnel-lose.tsx";
import { lineWords, remarketingLine, sinceWords } from "./remarketing.ts";
import { useAfterRead } from "./use-after-read.ts";
import type { FunnelCardView, FunnelStage } from "./types.ts";

type Settled = { code: string | null };

export interface FunnelBoardActions {
  move: (card: string, stage: string) => Promise<Settled>;
  lose: LoseAct;
  undo: (card: string) => Promise<Settled>;
  answer: (card: string, accept: boolean) => Promise<Settled>;
}

type Card = BoardCard & { view: FunnelCardView };

/** A card's name: the person's, else the end of their number, else "Sem nome". */
export function cardName(card: Pick<FunnelCardView, "name" | "wa_end">, words: Record<string, string>): string {
  if (card.name) return card.name;
  if (card.wa_end) return fillTemplate(words["card.unnamed"] ?? "", { end: card.wa_end });
  return words["card.no_name"] ?? "";
}

/**
 * What a tile says on the board (MK-018): OneJur's suggestion or reading first, then its remarketing, then how long a
 * contact with a person of the firm has not answered, then the rest.
 */
function tileLine(
  view: FunnelCardView,
  stageName: (id: string) => string | null,
  now: Date,
  words: Record<string, string>,
): string | null {
  const line = cardLine(view, stageName);
  if (line?.key === "card.suggested" || line?.key === "card.read") return lineText(line, words);
  const say = (key: string, values?: Record<string, string | number>) => fillTemplate(words[key] ?? "", values ?? {});
  const remarketing = remarketingLine(view.followup, now);
  // A loss undone says so in the card's panel; on the board the card is back like any other.
  if (remarketing && remarketing.key !== "line.kept") return lineWords(remarketing, say);
  // A card with a person of the firm says how long the contact has not answered.
  if (line?.key === "card.with" && view.last_direction === "out" && view.last_at) {
    const since = sinceWords(view.last_at, now, say);
    if (since) return say("card.with_waiting", { who: line.who, since });
  }
  return lineText(line, words);
}

/** A card's line in words, from the screen rule's key and values. */
export function lineText(line: CardLine, words: Record<string, string>): string | null {
  if (!line) return null;
  const { key, ...values } = line;
  return fillTemplate(words[key] ?? "", values as Record<string, string | number>);
}

export function FunnelBoard({
  label,
  wonHref,
  address,
  stages,
  columns,
  cards,
  reasons,
  firmReasons,
  mayMove,
  actions,
  words,
  boardWords,
  now,
}: {
  label: string;
  /**
   * The cases "Caso aberto" holds, as /casos lists them (marketing-6): of the board's area, those a card became in the
   * board's month, open or ended, never the whole firm's.
   */
  wonHref: string;
  address: FunnelAddress;
  stages: readonly FunnelStage[];
  /** How many each column holds: a stage's id, "won" or "lost". */
  columns: Readonly<Record<string, number>>;
  cards: readonly FunnelCardView[];
  reasons: readonly string[];
  firmReasons: readonly { id: string; name: string }[];
  /** Whether the person moves cards (a support visit only reads). */
  mayMove: boolean;
  actions: FunnelBoardActions;
  words: Record<string, string>;
  boardWords: BoardWords;
  /** The moment the page was read, so the server and the browser say a remarketing's day alike. */
  now: string;
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [losing, setLosing] = useState<{ card: FunnelCardView; settle: (lost: boolean) => void } | null>(null);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const { after, waiting } = useAfterRead(cards);
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");
  const refusal = (code: string) => words[`error.${code}`] ?? w("error.failed");
  const stageName = (id: string) => stages.find((stage) => stage.id === id)?.name ?? null;
  const firstStage = stages[0]?.id ?? null;

  // Each column's first cards, or all it read once a person opened it; the same list until the cards change, so a move
  // under way stays drawn in its new place until the server says where the card is.
  const shown = useMemo(() => {
    const out: Card[] = [];
    const seen = new Map<string, number>();
    for (const view of cards) {
      const column = columnOf(view);
      const count = (seen.get(column) ?? 0) + 1;
      seen.set(column, count);
      if (count > COLUMN_SHOWN && !open.has(column)) continue;
      out.push({
        id: view.id,
        column,
        label: cardName(view, words),
        fixed: view.outcome === "won",
        view,
      });
    }
    return out;
  }, [cards, open, words]);

  const read = (column: string) => cards.filter((view) => columnOf(view) === column).length;

  const act = (work: () => Promise<Settled>, done: string) =>
    start(async () => {
      const result = await work().catch(() => ({ code: "failed" }));
      if (result.code) setSaid({ text: refusal(result.code), error: true });
      else after(() => setSaid({ text: done, error: false }));
    });

  const move = async (cardId: string, column: string): Promise<boolean> => {
    const view = cards.find((card) => card.id === cardId);
    if (!view) return false;
    if (column === LOST_COLUMN) {
      // "Perdido" keeps the card only with a reason: the board waits for the person's answer.
      return new Promise<boolean>((settle) => setLosing({ card: view, settle }));
    }
    const result = await actions.move(cardId, column).catch(() => ({ code: "failed" }));
    if (result.code) {
      setSaid({ text: refusal(result.code), error: true });
      return false;
    }
    // A lost card brought back is said in sight: it left "Perdido" for a stage.
    const reopened =
      view.outcome === "lost"
        ? { text: w("done.reopened", { name: cardName(view, words), stage: stageName(column) ?? "" }), error: false }
        : null;
    after(() => setSaid(reopened));
    return true;
  };

  const footer = (column: string) => {
    const total = columns[column] ?? read(column);
    const more = total - COLUMN_SHOWN;
    const wonLink =
      column === WON_COLUMN && total > 0 ? (
        <Link href={wonHref} className="text-primary text-sm font-semibold">
          {w("column.won_cases")}
        </Link>
      ) : null;
    if (more <= 0) return wonLink;
    const opened = open.has(column);
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <button
          type="button"
          className="text-primary min-h-10 text-sm font-semibold"
          aria-expanded={opened}
          onClick={() =>
            setOpen((was) => {
              const next = new Set(was);
              if (opened) next.delete(column);
              else next.add(column);
              return next;
            })
          }
        >
          {opened ? w("column.less") : w("column.more", { count: more })}
        </button>
        {wonLink}
      </div>
    );
  };

  return (
    <>
      {said ? (
        <p
          role="status"
          className={`flex items-center gap-2 text-sm ${said.error ? "text-text-primary font-semibold" : "text-text-secondary-dark"}`}
        >
          {said.error ? <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" /> : null}
          {said.text}
        </p>
      ) : null}
      <Board<Card>
        label={label}
        columns={[
          ...stages.map((stage) => ({ key: stage.id, title: stage.name, count: columns[stage.id] ?? 0 })),
          { key: WON_COLUMN, title: w("column.won"), hint: w("column.won_hint"), count: columns[WON_COLUMN] ?? 0 },
          { key: LOST_COLUMN, title: w("column.lost"), hint: w("column.lost_hint"), count: columns[LOST_COLUMN] ?? 0 },
        ]}
        cards={shown}
        move={mayMove ? move : undefined}
        // "Caso aberto" never takes a card by hand: a card gets there when its case opens.
        accepts={(_card, column) => column !== WON_COLUMN}
        footer={footer}
        words={boardWords}
        renderCard={(card) => (
          <FunnelTile
            view={card.view}
            name={card.label}
            href={funnelHref(address, { card: card.id, stages: false })}
            line={tileLine(card.view, stageName, new Date(now), words)}
            act={cardAct(card.view, firstStage, mayMove)}
            busy={pending || waiting}
            onAnswer={(accept) =>
              act(
                () => actions.answer(card.id, accept),
                accept
                  ? w("done.moved", {
                      name: card.label,
                      stage: stageName(card.view.suggested?.stage_id ?? "") ?? "",
                    })
                  : w("done.dismissed", { name: card.label }),
              )
            }
            onUndo={() =>
              act(
                () => actions.undo(card.id),
                w("done.undone", { name: card.label, stage: stageName(card.view.moved?.from ?? "") ?? "" }),
              )
            }
            words={words}
          />
        )}
      />
      <LoseDialog
        card={losing?.card.id ?? null}
        name={losing ? cardName(losing.card, words) : ""}
        reasons={reasons}
        firmReasons={firmReasons}
        lose={actions.lose}
        onDone={(lost) => {
          const name = losing ? cardName(losing.card, words) : "";
          losing?.settle(lost);
          setLosing(null);
          if (lost) after(() => setSaid({ text: w("done.lost", { name }), error: false }));
        }}
        words={words}
      />
    </>
  );
}

function FunnelTile({
  view,
  name,
  href,
  line,
  act,
  busy,
  onAnswer,
  onUndo,
  words,
}: {
  view: FunnelCardView;
  name: string;
  href: string;
  line: string | null;
  act: ReturnType<typeof cardAct>;
  busy: boolean;
  onAnswer: (accept: boolean) => void;
  onUndo: () => void;
  words: Record<string, string>;
}) {
  const facts = [
    view.value_cents !== null ? reais(view.value_cents) : null,
    view.case_type,
    words[`origin.${view.origin}`] ?? null,
  ].filter((fact): fact is string => Boolean(fact));
  return (
    <div className="flex flex-col gap-1.5">
      <Link
        href={href}
        scroll={false}
        aria-label={fillTemplate(words["card.open"] ?? "", { name })}
        className="text-text-primary-dark text-sm font-semibold no-underline hover:underline"
      >
        {name}
      </Link>
      {facts.length > 0 ? (
        // One fact a line: joined by a dot in a flex row, the dot of a wrapped fact opened its own line under the value
        // on a narrow column (walk of 2026-12-16).
        <span className="text-text-muted flex flex-col gap-0.5 text-xs">
          {facts.map((fact, index) => (
            <span
              key={fact}
              className={index === 0 && view.value_cents !== null ? "text-text-primary font-semibold" : ""}
            >
              {fact}
            </span>
          ))}
        </span>
      ) : null}
      {line ? <span className="text-text-secondary-dark text-xs">{line}</span> : null}
      {act === "answer" ? (
        <span className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => onAnswer(true)}>
            {words["card.accept"]}
          </Button>
          <Button size="sm" variant="text" disabled={busy} onClick={() => onAnswer(false)}>
            {words["card.dismiss"]}
          </Button>
        </span>
      ) : null}
      {act === "undo" ? (
        <span className="pt-1">
          <Button size="sm" variant="text" disabled={busy} onClick={onUndo}>
            {words["card.undo"]}
          </Button>
        </span>
      ) : null}
      {act === "value" ? (
        <Link href={href} scroll={false} className="text-primary text-xs font-semibold">
          {words["card.value_add"]}
        </Link>
      ) : null}
    </div>
  );
}
