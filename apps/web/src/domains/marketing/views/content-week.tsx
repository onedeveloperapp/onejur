// The Hoje's "Conteúdo da semana" (parity MK-048): the week's pieces of the firm's own areas in the order of their days,
// each with the board's own words of where it stands and the dot of whose turn it is, the next to go out marked, and
// those still waiting for a lawyer or to be published from before the week first. Each line opens the piece's panel on
// the board. Drawn by the server; the Hoje leaves it out while the firm has not its Conteúdo on.
import { NewspaperClippingIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Card, CardTitle } from "../../../ui/card.tsx";
import { cn } from "../../../ui/cn.ts";
import { cardDay, contentWeekLines, pieceStanding, standingWords, type ContentWeekRead } from "./content.ts";
import { TURN_DOT } from "./content-turn.ts";
import { has, t } from "./words.ts";

const say = (key: string, values?: Record<string, string | number>) => (has(key) ? t(key, values) : "");

export function ContentWeekCard({ week, today }: { week: ContentWeekRead; today: string }) {
  const { lines, inWeek } = contentWeekLines(week, today);
  return (
    <Card>
      <CardTitle
        icon={<NewspaperClippingIcon size={22} aria-hidden />}
        aside={inWeek === 1 ? t("cnw.count_one") : t("cnw.count", { count: inWeek })}
      >
        {t("cnw.title")}
      </CardTitle>
      {lines.length > 0 ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {lines.map(({ piece, day, next }) => {
            const standing = pieceStanding(piece, today);
            return (
              <li key={piece.id} className="border-grey-100 flex items-start gap-2.5 border-t py-2.5 first:border-t-0">
                <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", TURN_DOT[standing.turn])} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-baseline justify-between gap-3">
                    <Link
                      className="text-text-primary min-w-0 truncate text-sm font-semibold"
                      href={`/marketing/conteudo?peca=${piece.id}`}
                    >
                      {piece.title}
                    </Link>
                    <span className="text-text-muted shrink-0 text-xs">{cardDay(day, today, say)}</span>
                  </span>
                  <span className="text-text-secondary-dark flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    {next ? (
                      <span className="bg-primary-tint text-text-primary rounded-full px-2 py-0.5 font-semibold">
                        {t("cnw.next")}
                      </span>
                    ) : null}
                    <span>{standingWords(standing, today, say)}</span>
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-text-secondary-dark text-sm">{t("cnw.none")}</p>
      )}
      <Link className="text-primary self-start text-sm font-semibold" href="/marketing/conteudo">
        {t("cnw.open")}
      </Link>
    </Card>
  );
}
