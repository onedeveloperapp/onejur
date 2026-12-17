"use client";

// The board of the control of the cases (parity TR-054): a column per step of a case's way and one for the court, each
// with how many it holds, their age and those past the step's limit (estoque-v1, said on the server), the cases there
// longest first, "Mostrar mais" and the list of /casos of the very same cut. Read only: OneJur moves the cases, so the
// kit's Board gets no `move` and nobody drags a card. Every word comes from the server.
import Link from "next/link";
import { Board, type BoardCard, type BoardColumn, type BoardWords } from "../../../ui/board.tsx";
import { Chip } from "../../../ui/chip.tsx";

export interface ControlCard extends BoardCard {
  href: string;
  /** "Caso 12". */
  title: string;
  people: string | null;
  /** "Com o cliente": who has the case now. */
  holder: string | null;
  /** "Há 20 dias nesta etapa", "Chegou hoje". */
  age: string | null;
  stagnant: boolean;
  test: boolean;
}

export interface ControlColumnFoot {
  more: { href: string; label: string } | null;
  list: { href: string; label: string } | null;
  stagnant: { href: string; label: string } | null;
}

export function ControlBoard({
  label,
  columns,
  cards,
  feet,
  words,
}: {
  label: string;
  columns: BoardColumn[];
  cards: ControlCard[];
  feet: Record<string, ControlColumnFoot>;
  words: BoardWords & { stagnant: string; test: string };
}) {
  return (
    <Board<ControlCard>
      label={label}
      columns={columns}
      cards={cards}
      words={words}
      renderCard={(card) => (
        <Link href={card.href} className="text-text-primary flex flex-col gap-1 no-underline">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold">{card.title}</span>
            {card.test ? <Chip tone="neutral">{words.test}</Chip> : null}
            {card.stagnant ? <Chip tone="warning">{words.stagnant}</Chip> : null}
          </span>
          {card.people ? <span className="text-text-secondary-dark text-sm">{card.people}</span> : null}
          {card.holder || card.age ? (
            <span className="text-text-muted text-xs">{[card.holder, card.age].filter(Boolean).join(" · ")}</span>
          ) : null}
        </Link>
      )}
      footer={(key) => {
        const foot = feet[key];
        if (!foot) return null;
        return (
          <span className="flex flex-col gap-1 text-sm">
            {foot.stagnant ? (
              <Link href={foot.stagnant.href} className="text-text-primary font-semibold">
                {foot.stagnant.label}
              </Link>
            ) : null}
            {foot.more ? (
              <Link href={foot.more.href} scroll={false} className="text-primary">
                {foot.more.label}
              </Link>
            ) : null}
            {foot.list ? (
              <Link href={foot.list.href} className="text-primary">
                {foot.list.label}
              </Link>
            ) : null}
          </span>
        );
      }}
    />
  );
}
