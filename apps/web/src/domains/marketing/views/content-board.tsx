"use client";

// The board of the Conteúdo (parity MK-047; the canvas of the Conteúdo, 2026-12-07): the kit's Board with the
// pieces' columns, where OneJur moves the pieces and nobody drags. Each card says what it is, its title, its area and
// day, why it is there and, in one line with a dot of whose turn it is, where it stands; the whole card opens the
// piece's panel by the address. The page says every word on the server: the island only draws.
import Link from "next/link";
import { Board, type BoardCard, type BoardColumn, type BoardWords } from "../../../ui/board.tsx";
import { cn } from "../../../ui/cn.ts";

export type ContentTurn = "person" | "onejur" | "done";

/** One piece as the board draws it, every word already said. */
export interface ContentTile extends BoardCard {
  kind: string;
  meta: string;
  why: string | null;
  standing: string;
  turn: ContentTurn;
  href: string;
}

const TURN_DOT: Record<ContentTurn, string> = {
  person: "bg-warning",
  onejur: "bg-primary",
  done: "bg-success",
};

export function ContentBoard({
  label,
  columns,
  tiles,
  legend,
  words,
}: {
  label: string;
  columns: readonly BoardColumn[];
  tiles: readonly ContentTile[];
  legend: readonly { turn: ContentTurn; text: string }[];
  words: BoardWords;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Board
        label={label}
        columns={columns}
        cards={tiles}
        words={words}
        renderCard={(tile) => (
          <Link href={tile.href} scroll={false} className="text-text-primary flex min-w-0 flex-col gap-1 no-underline">
            <span className="text-text-muted text-xs">{tile.kind}</span>
            <span className="text-text-primary text-sm font-bold">{tile.label}</span>
            {tile.meta ? <span className="text-text-secondary-dark text-xs">{tile.meta}</span> : null}
            {tile.why ? <span className="text-text-secondary-dark text-xs">{tile.why}</span> : null}
            <span className="flex items-start gap-1.5">
              <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", TURN_DOT[tile.turn])} />
              <span className="text-text-primary text-xs">{tile.standing}</span>
            </span>
          </Link>
        )}
      />
      <p className="text-text-muted m-0 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {legend.map((item) => (
          <span key={item.turn} className="inline-flex items-center gap-1.5">
            <span aria-hidden className={cn("size-2 rounded-full", TURN_DOT[item.turn])} />
            {item.text}
          </span>
        ))}
      </p>
    </div>
  );
}
