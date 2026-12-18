// Who the firm serves (parity MK-021), after the list of Pessoas: the same people counted eight ways, each a tile of one
// card (its icon in a tinted column, its name, its three largest parts with a bar each, how many more there are), an
// even number of tiles so no row ends with a hole. With no area, every person of the firm; with one of its areas, chosen
// above the tiles, only who has a case there, and its kinds of case in place of the areas (a module's area is offered
// only to the firm that has it, and its kinds of case are the module's). The standing tile is the menu's own rule: with
// no area each of its lines opens the view it counts, with the same number.
import { UF_NAMES, type Uf } from "@onejur/fields";
import {
  BriefcaseIcon,
  BuildingsIcon,
  CakeIcon,
  ChartBarIcon,
  GavelIcon,
  MapTrifoldIcon,
  SignpostIcon,
  SquaresFourIcon,
  TagIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  casesWords as t,
  type PeopleDim,
  type PeopleNumbers,
  type PeopleTally,
} from "../../../../domains/casos/index.ts";
import {
  channelNameKey,
  marketingHas,
  marketingWords,
  type ResultChannel,
} from "../../../../domains/marketing/index.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { cn } from "../../../../ui/cn.ts";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { DOT, ICON, TINT } from "../../../../ui/tone.ts";

/** Where the card is, so choosing an area brings the page back to it. */
export const NUMBERS_ANCHOR = "quem-atende";

const share = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "0%");

interface Line {
  key: string;
  label: string;
  count: number;
  href?: string;
}

function Tile({
  icon,
  title,
  lines,
  whole,
  more,
}: {
  icon: ReactNode;
  title: string;
  lines: Line[];
  whole: number;
  more: number;
}) {
  return (
    <div className="border-grey-100 flex gap-3 rounded-xl border p-3">
      <span
        aria-hidden
        className={cn("flex w-14 flex-none justify-center rounded-xl pt-3", TINT.primary, ICON.primary)}
      >
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2 py-1">
        <h3 className="text-text-primary text-sm font-bold">{title}</h3>
        {lines.length === 0 ? (
          <p className="text-text-muted m-0 text-sm">{t("people.numbers.nothing")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {lines.map((line) => {
              const words = (
                <>
                  <span className="min-w-0 [overflow-wrap:anywhere]">{line.label}</span>
                  <span className="text-text-primary font-semibold tabular-nums">{line.count}</span>
                </>
              );
              return (
                <li key={line.key} className="flex flex-col gap-1">
                  {line.href ? (
                    <Link
                      href={line.href}
                      className="text-text-secondary-dark hover:text-text-primary flex justify-between gap-2 text-sm"
                    >
                      {words}
                    </Link>
                  ) : (
                    <span className="text-text-secondary-dark flex justify-between gap-2 text-sm">{words}</span>
                  )}
                  <span aria-hidden className="bg-grey-50 h-1.5 overflow-hidden rounded-full">
                    <span
                      className={cn("block h-full rounded-full", DOT.primary)}
                      style={{ width: share(line.count, whole) }}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {more > 0 ? <p className="text-text-muted m-0 text-xs">{t("people.numbers.more", { count: more })}</p> : null}
      </div>
    </div>
  );
}

/** A tile's lines from what the database counted, each named by `name`. */
function linesOf(tally: PeopleTally | undefined, name: (key: string, given: string | null) => string): Line[] {
  return (tally?.items ?? []).map((item) => ({ key: item.key, label: name(item.key, item.name), count: item.count }));
}

// The channels by the names the Resultados give them, so both pages say a channel alike.
const channelName = (key: string) => {
  const word = channelNameKey(key as ResultChannel);
  return marketingHas(word) ? marketingWords(word) : key;
};
const ufName = (key: string) => UF_NAMES[key as Uf] ?? key;
const AGES = ["minor", "18_29", "30_39", "40_49", "50_59", "60", "unknown"] as const;
const ageName = (key: string) =>
  (AGES as readonly string[]).includes(key) ? t(`people.numbers.age.${key as (typeof AGES)[number]}`) : key;
const OUTCOMES = ["procedente", "parcial", "improcedente", "acordo"] as const;
const outcomeName = (key: string) =>
  (OUTCOMES as readonly string[]).includes(key) ? t(`people.numbers.outcome.${key as (typeof OUTCOMES)[number]}`) : key;

export function PeopleNumbersCard({
  numbers,
  areaHref,
  viewHref,
}: {
  numbers: PeopleNumbers;
  /** The page with this area chosen (null for every area), back at the card. */
  areaHref: (area: string | null) => string;
  /** The list in one of its views: with no area, a line of the standing opens the view it counts. */
  viewHref: (view: "em-andamento" | "sem-caso" | "sem-marketing") => string;
}) {
  const { area, dims, standing, registered } = numbers;
  const tile = (
    dim: PeopleDim,
    icon: ReactNode,
    title: string,
    name: (key: string, given: string | null) => string,
  ) => {
    const tally = dims[dim];
    return (
      <Tile
        key={dim}
        icon={icon}
        title={title}
        lines={linesOf(tally, name)}
        whole={tally?.whole ?? 0}
        more={Math.max(0, (tally?.distinct ?? 0) - (tally?.items.length ?? 0))}
      />
    );
  };
  const situation: Line[] = (
    [
      ["em-andamento", standing.open],
      ["sem-caso", standing.none],
      ["sem-marketing", standing.marketing_off],
    ] as const
  ).map(([view, count]) => ({
    key: view,
    label: t(`people.view.${view}`),
    count,
    href: area ? undefined : viewHref(view),
  }));
  const pill = (chosen: boolean) =>
    cn(
      "inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-semibold no-underline",
      chosen
        ? "border-primary bg-primary-tint text-text-primary"
        : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
    );
  const given = (key: string, name: string | null) => name ?? key;

  return (
    <section id={NUMBERS_ANCHOR} aria-labelledby={`${NUMBERS_ANCHOR}-title`}>
      <Card className="flex flex-col gap-4">
        <CardTitle icon={<ChartBarIcon size={22} aria-hidden />} hint={t("people.numbers.hint")}>
          <span id={`${NUMBERS_ANCHOR}-title`}>{t("people.numbers.title")}</span>
        </CardTitle>
        {numbers.areas.length > 1 ? (
          <nav aria-label={t("people.numbers.areas")} className="flex flex-wrap gap-2">
            <Link href={areaHref(null)} aria-current={area ? undefined : "page"} className={pill(!area)}>
              {t("people.numbers.area_all")}
            </Link>
            {numbers.areas.map((one) => (
              <Link
                key={one.id}
                href={areaHref(one.id)}
                aria-current={area?.id === one.id ? "page" : undefined}
                className={pill(area?.id === one.id)}
              >
                {one.name}
              </Link>
            ))}
          </nav>
        ) : null}
        {area && registered === 0 ? (
          <EmptyState
            illustration="numeros"
            layout="row"
            title={t("people.numbers.area_empty")}
            line={t("people.numbers.area_empty_line")}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Tile
              icon={<UsersThreeIcon size={24} />}
              title={t("people.numbers.dim.standing")}
              lines={situation}
              whole={registered}
              more={0}
            />
            {tile("channel", <SignpostIcon size={24} />, t("people.numbers.dim.channel"), channelName)}
            {tile("age", <CakeIcon size={24} />, t("people.numbers.dim.age"), ageName)}
            {area
              ? tile("case_type", <TagIcon size={24} />, t("people.numbers.dim.case_type"), given)
              : tile("area", <SquaresFourIcon size={24} />, t("people.numbers.dim.area"), given)}
            {tile("outcome", <GavelIcon size={24} />, t("people.numbers.dim.outcome"), outcomeName)}
            {tile("city", <BuildingsIcon size={24} />, t("people.numbers.dim.city"), given)}
            {tile("uf", <MapTrifoldIcon size={24} />, t("people.numbers.dim.uf"), ufName)}
            {tile("profession", <BriefcaseIcon size={24} />, t("people.numbers.dim.profession"), given)}
          </div>
        )}
      </Card>
    </section>
  );
}
