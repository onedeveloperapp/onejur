"use client";

// The board of the Conteúdo (parity MK-047; the canvas of the Conteúdo, 2026-12-07): the kit's Board with the
// pieces' columns, where OneJur moves the pieces and nobody drags. Each card shows its art's first slide when it has
// one (MK-053: drawn in the browser with the code of the files, loaded only when a card has an art), then says what it
// is, its title, its area and day, why it is there and, in one line with a dot of whose turn it is, where it stands;
// the whole card opens the piece's panel by the address. The page says every word on the server: the island only draws.
import Link from "next/link";
import { lazy, Suspense } from "react";
import { Board, type BoardCard, type BoardColumn, type BoardWords } from "../../../ui/board.tsx";
import { cn } from "../../../ui/cn.ts";
import type { DrawnArt } from "./art-canvas.tsx";
import { type ContentTurn, TURN_DOT } from "./content-turn.ts";

export type { ContentTurn };

const ArtFirstSlide = lazy(() => import("./art-canvas.tsx"));

/** One piece as the board draws it, every word already said. */
export interface ContentTile extends BoardCard {
  kind: string;
  meta: string;
  why: string | null;
  standing: string;
  turn: ContentTurn;
  href: string;
  /** The art's first slide, with what it says for who cannot see it; none without an art to draw. */
  art: { art: DrawnArt; logoUrl: string | null; label: string } | null;
}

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
            {tile.art ? (
              <Suspense
                fallback={
                  <span
                    aria-hidden
                    className="bg-grey-100 block w-full rounded-sm"
                    style={{ aspectRatio: tile.art.art.ratio.replace(":", " / ") }}
                  />
                }
              >
                <ArtFirstSlide art={tile.art.art} logoUrl={tile.art.logoUrl} label={tile.art.label} />
              </Suspense>
            ) : null}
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
