"use client";

// The candidates of a vacancy on the kit's Board (parity TR-070): the columns of the selection, the cards in the order
// they arrived, each with where the person came from, OneJur's reading and each criterion's mark by its number (met,
// not met, not informed: never a count nor a score), and its panel one click away. Only a person moves a card, by
// dragging it, by its grip on a phone or by "Mover para" in its menu; a move the database refuses goes back. A vacancy
// that is not open is read only.
import Link from "next/link";
import { Board, type BoardCard, type BoardColumn, type BoardWords } from "../../../ui/board.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import type { MarkState, Reading } from "./vagas-tipos.ts";

export interface CandidateBoardCard extends BoardCard {
  name: string;
  /** Where the person came from, in words. */
  source: string;
  reading: Reading;
  /** Why OneJur did not read the résumé, in words. */
  failed: string | null;
  bank: boolean;
  comments: number;
  marks: { position: number; state: MarkState }[];
}

export interface CandidatesBoardWords {
  board: BoardWords;
  /** The reading's state, by its value. */
  reading: Record<Reading, string>;
  /** "Critério {position}: {state}" */
  markAria: string;
  marks: Record<MarkState, string>;
  /** "Abrir {name}" */
  open: string;
  /** "{count} comentários" */
  comments: string;
  commentsOne: string;
  bank: string;
  failed: string;
}

const MARK_TONE: Record<MarkState, string> = {
  met: "bg-success-tint text-text-primary border-success",
  unmet: "bg-grey-50 text-text-primary border-grey-300",
  unknown: "bg-background-paper text-text-muted border-grey-200 border-dashed",
};
const MARK_SIGN: Record<MarkState, string> = { met: "✓", unmet: "✗", unknown: "?" };

function Card({ card, words }: { card: CandidateBoardCard; words: CandidatesBoardWords }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Link
        href={`/equipe/vagas/candidato/${card.id}`}
        className="text-text-primary font-semibold no-underline hover:underline"
        aria-label={fillTemplate(words.open, { name: card.name })}
      >
        {card.name}
      </Link>
      <span className="text-text-muted text-xs">
        {card.source}
        {card.bank ? ` · ${words.bank}` : ""}
      </span>
      <span className="text-text-secondary-dark flex items-start gap-1.5 text-xs">
        <span
          aria-hidden
          className={`mt-1 size-2 shrink-0 rounded-full ${
            card.reading === "read"
              ? "bg-success"
              : card.reading === "waiting"
                ? "bg-primary animate-pulse"
                : card.reading === "failed"
                  ? "bg-warning"
                  : "bg-grey-500"
          }`}
        />
        <span>
          {words.reading[card.reading]}
          {card.reading === "failed" && card.failed ? `. ${card.failed}` : ""}
        </span>
      </span>
      {card.marks.length > 0 ? (
        <ul className="m-0 flex list-none flex-wrap gap-1 p-0">
          {card.marks.map((mark) => (
            <li
              key={mark.position}
              title={fillTemplate(words.markAria, { position: mark.position, state: words.marks[mark.state] })}
              aria-label={fillTemplate(words.markAria, { position: mark.position, state: words.marks[mark.state] })}
              className={`inline-flex h-6 min-w-9 items-center justify-center gap-0.5 rounded-md border px-1.5 text-xs font-semibold tabular-nums ${MARK_TONE[mark.state]}`}
            >
              <span>{mark.position}</span>
              <span aria-hidden>{MARK_SIGN[mark.state]}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {card.comments > 0 ? (
        <span className="text-text-muted text-xs">
          {card.comments === 1 ? words.commentsOne : fillTemplate(words.comments, { count: card.comments })}
        </span>
      ) : null}
    </div>
  );
}

export function CandidatesBoard({
  label,
  columns,
  cards,
  move,
  words,
}: {
  label: string;
  columns: readonly BoardColumn[];
  cards: readonly CandidateBoardCard[];
  /** Keeps a person's move; with none, the board is read only (a vacancy not open). */
  move?: (candidate: string, stage: string) => Promise<{ code: string | null }>;
  words: CandidatesBoardWords;
}) {
  return (
    <Board<CandidateBoardCard>
      label={label}
      columns={columns}
      cards={cards}
      words={words.board}
      renderCard={(card) => <Card card={card} words={words} />}
      move={
        move
          ? async (cardId, toColumn) => {
              const done = await move(cardId, toColumn).catch(() => ({ code: "failed" }));
              return done.code === null;
            }
          : undefined
      }
    />
  );
}
