"use client";

// A board of columns and cards (docs/PLANO.md 4.6; parity TR-029), shared by the firm's tasks, the candidates of a
// vacancy, the control of the cases and, with F12, the funnel and the content. Who uses it gives the columns, the cards
// and each card's content; the board draws the frame, the drag and the menu. A person moves a card by dragging it with
// the mouse, by its grip on a touch screen, or with "Mover para" in its menu from the keyboard; the board shows the card
// in its new place at once and hands the move to `move`, which says whether it was kept: when it was not, the card goes
// back and the board says so. With no `move` nobody drags (OneJur moves the cards: the control of the cases), and a
// locked card (OneJur's own work) or a fixed one (its course ended) is never dragged nor offered a move. A column may
// keep a dropped card from staying (`accepts`), and `move` may ask the person first (a lost lead's reason), saying
// false when they do not go on. A move the server refused is said on the card that went back, for a few seconds, and to
// a reader. A board with no card in any column draws the page's one empty state (`empty`) in place of a row of empty
// columns. On a phone the board opens at the first column that holds a card, once, so a person's own scroll is never
// undone; wider than its place, it shows an arrow on each side that has more columns, only while it has. MIT only: no
// component of a paid licence (rule 16).
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react/ssr";
import {
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { fillTemplate as fillIn } from "./fill-template.ts";

export interface BoardColumn {
  key: string;
  title: string;
  /** A short line under the title ("parados há mais de 30 dias: 2"). */
  hint?: string;
  /** How many the column holds when it draws fewer; its cards' count otherwise. */
  count?: number;
}

export interface BoardCard {
  id: string;
  column: string;
  /** The card's name to a screen reader and in its menu ("Conferir a partilha"). */
  label: string;
  /** OneJur's own card: never dragged, never offered a move, drawn on the primary's tint. */
  locked?: boolean;
  /** A card whose course ended (a lead that became a case): never dragged nor offered a move, drawn as the others. */
  fixed?: boolean;
}

/** The board's words, from the kit's catalog on the server (`boardWords()`), with their {names} for the island. */
export interface BoardWords {
  /** "Mover para {column}" */
  moveTo: string;
  /** "{card} foi para {column}." */
  moved: string;
  /** "Não deu para mover {card}. O cartão voltou." */
  refused: string;
  /** "Nada aqui" */
  empty: string;
  /** "O que fazer com {card}" */
  menu: string;
  /** "Ver as colunas à esquerda" */
  moreLeft?: string;
  /** "Ver as colunas à direita" */
  moreRight?: string;
}

type Drag = { id: string; pointerId: number; startX: number; startY: number; x: number; y: number; active: boolean };
/** A move under way, over the cards it was made on: once new cards arrive, the server has said where the card is. */
type Pending = { id: string; column: string; over: readonly BoardCard[] };

const MOUSE = "mouse";
/** What inside a card keeps its own press: a link, a button, a field. */
const INNER = "button, a, input, textarea, select, summary";

const ITEM =
  "text-text-primary hover:bg-grey-25 flex h-10 w-full items-center rounded-md px-2.5 text-left text-sm font-semibold";

/** How long the card that went back says so. */
const REFUSED_MS = 6000;

const ARROW =
  "border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 absolute top-2 z-10 inline-flex size-11 cursor-pointer items-center justify-center rounded-full border shadow-md";

export function Board<C extends BoardCard>({
  label,
  columns,
  cards,
  renderCard,
  move,
  accepts,
  footer,
  empty,
  words,
}: {
  /** The board's name to a screen reader ("Quadro de tarefas"). */
  label: string;
  columns: readonly BoardColumn[];
  /** The cards, in their order within each column. */
  cards: readonly C[];
  renderCard: (card: C) => ReactNode;
  /** Keeps a move; false, or a failure, and the card goes back. With none, nobody drags. */
  move?: (cardId: string, toColumn: string) => Promise<boolean>;
  /** Whether a card may go to a column (all may, by default). */
  accepts?: (card: C, toColumn: string) => boolean;
  /** What closes a column: a "Mostrar mais", a link to the list. */
  footer?: (columnKey: string) => ReactNode;
  /** The empty state drawn in place of the columns when no column holds a card (why, and the one action). */
  empty?: ReactNode;
  words: BoardWords;
}) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const root = useRef<HTMLDivElement | null>(null);
  const refusedTimer = useRef<number | undefined>(undefined);
  const moves = Boolean(move);

  const movable = useCallback((card: C) => moves && !card.locked && !card.fixed, [moves]);
  const allowed = useCallback(
    (card: C, column: string) => column !== card.column && (accepts ? accepts(card, column) : true),
    [accepts],
  );

  // The cards as drawn: a move under way shown in its new column, at its end, until the cards the server sends next.
  const shown = useMemo(() => {
    if (!pending || pending.over !== cards) return cards;
    const moving = cards.find((card) => card.id === pending.id);
    if (!moving || moving.column === pending.column) return cards;
    return [...cards.filter((card) => card.id !== pending.id), { ...moving, column: pending.column }];
  }, [cards, pending]);

  const go = useCallback(
    async (card: C, column: string) => {
      if (!move || !movable(card) || !allowed(card, column)) return;
      const title = columns.find((item) => item.key === column)?.title ?? "";
      setPending({ id: card.id, column, over: cards });
      const kept = await move(card.id, column).catch(() => false);
      if (!kept) setPending(null);
      setSaid(
        kept ? fillIn(words.moved, { card: card.label, column: title }) : fillIn(words.refused, { card: card.label }),
      );
      // The card that went back says so where the person looks, for a few seconds.
      window.clearTimeout(refusedTimer.current);
      setRefused(kept ? null : card.id);
      if (!kept) refusedTimer.current = window.setTimeout(() => setRefused(null), REFUSED_MS);
    },
    [allowed, cards, columns, movable, move, words],
  );

  // The column under the pointer, when the card may go there.
  const locate = useCallback(
    (x: number, y: number, card: C): string | null => {
      const under = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-board-column]");
      if (!under || !root.current?.contains(under)) return null;
      const column = under.dataset.boardColumn ?? "";
      return allowed(card, column) ? column : null;
    },
    [allowed],
  );

  const start = (event: ReactPointerEvent<HTMLElement>, card: C, fromGrip: boolean) => {
    if (movable(card) === false || event.button !== 0) return;
    // The mouse drags the whole card; a finger only its grip, so the page still scrolls under it.
    const finger = event.pointerType !== MOUSE;
    const inner = (event.target as HTMLElement).closest(INNER) !== null;
    if (fromGrip === false && (finger || inner)) return;
    setDrag({
      id: card.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      active: false,
    });
  };

  useEffect(() => {
    if (!drag) return;
    const card = cards.find((item) => item.id === drag.id);
    if (!card) return;
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== drag.pointerId) return;
      const far = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 6;
      if (!drag.active && !far) return;
      event.preventDefault();
      setDrag({ ...drag, x: event.clientX, y: event.clientY, active: true });
      setTarget(locate(event.clientX, event.clientY, card));
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== drag.pointerId) return;
      const column = drag.active ? locate(event.clientX, event.clientY, card) : null;
      setDrag(null);
      setTarget(null);
      if (column) void go(card, column);
    };
    const onCancel = () => {
      setDrag(null);
      setTarget(null);
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
  }, [cards, drag, go, locate]);

  // A click that ended a drag is no click on the card.
  const swallow = useRef(false);
  useEffect(() => {
    if (drag?.active) swallow.current = true;
  }, [drag]);

  // An open menu closes on Escape or a press outside it.
  useEffect(() => {
    if (!menu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    const onDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest(`[data-board-menu="${CSS.escape(menu)}"]`)) setMenu(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [menu]);

  // The board opens at the first column with a card when that column is out of sight, once.
  const opened = useRef(false);
  useEffect(() => {
    const frame = root.current;
    if (opened.current || !frame || cards.length === 0) return;
    opened.current = true;
    const first = columns.find((column) => cards.some((card) => card.column === column.key));
    const element = first ? frame.querySelector<HTMLElement>(`[data-board-column="${CSS.escape(first.key)}"]`) : null;
    if (!element) return;
    const box = element.getBoundingClientRect();
    const outer = frame.getBoundingClientRect();
    if (box.right > outer.right) frame.scrollLeft += box.left - outer.left;
  }, [cards, columns]);

  const bare = Boolean(empty) && cards.length === 0;

  // Whether there are more columns to either side of what is in sight: read on scroll and when the board resizes.
  useEffect(() => {
    const frame = root.current;
    if (!frame) return undefined;
    const read = () => {
      const left = frame.scrollLeft > 4;
      const right = frame.scrollLeft + frame.clientWidth < frame.scrollWidth - 4;
      setMore((was) => (was.left === left && was.right === right ? was : { left, right }));
    };
    const watch = new ResizeObserver(read);
    watch.observe(frame);
    frame.addEventListener("scroll", read, { passive: true });
    return () => {
      watch.disconnect();
      frame.removeEventListener("scroll", read);
    };
  }, [bare]);
  useEffect(() => () => window.clearTimeout(refusedTimer.current), []);

  const slide = (way: -1 | 1) => {
    const frame = root.current;
    const column = frame?.querySelector<HTMLElement>("[data-board-column]");
    if (!frame || !column) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    frame.scrollBy({ left: way * (column.offsetWidth + 12), behavior: still ? "auto" : "smooth" });
  };

  const dragged = drag?.active ? shown.find((card) => card.id === drag.id) : null;

  if (bare) {
    return (
      <div role="region" aria-label={label}>
        {empty}
      </div>
    );
  }

  return (
    <div role="region" aria-label={label} className="relative">
      {more.left && words.moreLeft ? (
        <button type="button" aria-label={words.moreLeft} onClick={() => slide(-1)} className={`${ARROW} -left-2`}>
          <CaretLeftIcon size={20} aria-hidden />
        </button>
      ) : null}
      {more.right && words.moreRight ? (
        <button type="button" aria-label={words.moreRight} onClick={() => slide(1)} className={`${ARROW} -right-2`}>
          <CaretRightIcon size={20} aria-hidden />
        </button>
      ) : null}
      <div ref={root} className="overflow-x-auto pb-2">
        <div
          className="grid gap-3"
          style={{ gridTemplateColumns: `repeat(${Math.max(columns.length, 1)}, minmax(15rem, 1fr))` }}
        >
          {columns.map((column) => {
            const inColumn = shown.filter((card) => card.column === column.key);
            const isTarget = target === column.key;
            return (
              <section
                key={column.key}
                aria-labelledby={`quadro-${column.key}`}
                data-board-column={column.key}
                className={`flex min-h-40 flex-col gap-2 rounded-xl p-2 transition-colors ${
                  isTarget ? "bg-primary-tint outline-primary outline-2 outline-dashed" : "bg-grey-50"
                }`}
              >
                <div className="flex flex-col gap-0.5 px-1 pt-1">
                  <div className="flex items-center gap-2">
                    <h3 id={`quadro-${column.key}`} className="text-text-primary text-sm font-bold">
                      {column.title}
                    </h3>
                    <span className="bg-background-paper text-text-muted rounded-full px-2 text-xs font-semibold tabular-nums">
                      {column.count === undefined
                        ? inColumn.length
                        : // A count given by the page follows a move still on its way, as the cards drawn do.
                          column.count + inColumn.length - cards.filter((card) => card.column === column.key).length}
                    </span>
                  </div>
                  {column.hint ? <span className="text-text-muted text-xs">{column.hint}</span> : null}
                </div>

                <ul className="flex flex-col gap-2">
                  {inColumn.map((card) => {
                    const targets = movable(card) ? columns.filter((item) => allowed(card, item.key)) : [];
                    const being = drag?.active && drag.id === card.id;
                    const open = menu === card.id;
                    return (
                      <li key={card.id} data-board-card={card.id}>
                        <article
                          aria-label={card.label}
                          onPointerDown={(event) => start(event, card, false)}
                          onClickCapture={(event) => {
                            if (swallow.current) {
                              swallow.current = false;
                              event.stopPropagation();
                              event.preventDefault();
                            }
                          }}
                          className={`relative flex flex-wrap gap-1 rounded-xl border p-3 shadow-xs ${
                            card.locked ? "border-primary/30 bg-primary-tint" : "border-grey-100 bg-background-paper"
                          } ${movable(card) ? "cursor-grab" : ""} ${being ? "opacity-40" : ""}`}
                        >
                          {movable(card) ? (
                            <span
                              aria-hidden
                              onPointerDown={(event) => {
                                event.stopPropagation();
                                start(event, card, true);
                              }}
                              className="text-text-muted -ml-1 flex w-4 shrink-0 cursor-grab touch-none items-start justify-center pt-0.5 select-none"
                            >
                              <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden>
                                <circle cx="2.5" cy="3" r="1.5" />
                                <circle cx="7.5" cy="3" r="1.5" />
                                <circle cx="2.5" cy="8" r="1.5" />
                                <circle cx="7.5" cy="8" r="1.5" />
                                <circle cx="2.5" cy="13" r="1.5" />
                                <circle cx="7.5" cy="13" r="1.5" />
                              </svg>
                            </span>
                          ) : null}
                          <div className="min-w-0 flex-1">{renderCard(card)}</div>
                          {targets.length > 0 ? (
                            <div data-board-menu={card.id} className="-mt-1 -mr-1 shrink-0">
                              <button
                                type="button"
                                aria-label={fillIn(words.menu, { card: card.label })}
                                aria-expanded={open}
                                onClick={() => setMenu(open ? null : card.id)}
                                className="text-text-muted hover:bg-grey-25 flex size-8 items-center justify-center rounded-md"
                              >
                                <svg width="16" height="4" viewBox="0 0 16 4" fill="currentColor" aria-hidden>
                                  <circle cx="2" cy="2" r="1.6" />
                                  <circle cx="8" cy="2" r="1.6" />
                                  <circle cx="14" cy="2" r="1.6" />
                                </svg>
                              </button>
                            </div>
                          ) : null}
                          {refused === card.id ? (
                            <p className="text-text-primary flex basis-full items-center gap-1.5 pt-1 text-sm">
                              <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
                              {fillIn(words.refused, { card: card.label })}
                            </p>
                          ) : null}
                          {/* In the card's own flow, never over it: the board scrolls sideways, and a menu laid over
                            the columns would be cut at their edge. */}
                          {open && targets.length > 0 ? (
                            <div
                              data-board-menu={card.id}
                              className="border-grey-100 flex basis-full flex-col border-t pt-1"
                            >
                              {targets.map((item) => (
                                <button
                                  key={item.key}
                                  type="button"
                                  className={ITEM}
                                  onClick={() => {
                                    setMenu(null);
                                    void go(card, item.key);
                                  }}
                                >
                                  {fillIn(words.moveTo, { column: item.title })}
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </article>
                      </li>
                    );
                  })}
                </ul>

                {inColumn.length === 0 && !isTarget ? (
                  <p className="border-grey-200 text-text-muted rounded-xl border border-dashed px-3 py-4 text-center text-sm">
                    {words.empty}
                  </p>
                ) : null}

                {footer ? <div className="px-1">{footer(column.key)}</div> : null}
              </section>
            );
          })}
        </div>

        {dragged ? (
          <div
            aria-hidden
            className="border-primary bg-background-paper text-text-primary pointer-events-none fixed z-50 max-w-64 rounded-xl border px-3 py-2 text-sm font-semibold shadow-lg"
            style={{ left: (drag?.x ?? 0) + 8, top: (drag?.y ?? 0) + 8 }}
          >
            {dragged.label}
          </div>
        ) : null}

        <span role="status" aria-live="polite" className="sr-only">
          {said}
        </span>
      </div>
    </div>
  );
}
