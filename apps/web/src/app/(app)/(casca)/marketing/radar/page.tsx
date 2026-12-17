// The Radar geral (docs/PLANO.md F12; parity MK-067, MK-068; the canvas "Radar", the owner on 2026-12-06): the market
// where the firm works, in public numbers, to plan where to act and what to talk about, for anybody of the firm. The
// lawyers of the country or of a state (`?uf=`), lawyers for every 100 thousand people and people for each lawyer; the
// map of the states in up to five bands from the data, drawn on the server, a click on a state choosing it; and the
// table of the 27, which a phone reads with no sideways scroll. Counts only, never a person. Numbers not read yet are
// said as OneJur's reading still to come, never drawn as an empty map; a read that failed is said as such. General
// management first: a module's numbers on the Radar come with the module (F13).
import { MapTrifoldIcon, RankingIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { UF_NAMES, UFS, type Uf } from "@onejur/fields";
import { StateSelect } from "../../../../../domains/marketing/client.ts";
import {
  marketingWords as t,
  radarDay,
  radarUfOf,
  radarView,
  readRadar,
  type RadarRow,
  type RadarStates,
  type RadarView,
} from "../../../../../domains/marketing/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { BrazilMap, MAP_NONE, MAP_SHADES, type MapLegendItem } from "../../../../../ui/brazil-map.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { NumberCard } from "../../../../../ui/number-card.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { MarketingTabs } from "../marketing-tabs.tsx";

export const metadata = { title: t("radar.title") };

const PATH = "/marketing/radar";
const whole = (value: number) => value.toLocaleString("pt-BR");
const nameOf = (uf: string) => UF_NAMES[uf as Uf] ?? uf;
/** A state's address, or the country's when it is the one chosen: a second click goes back. */
const hrefOf = (uf: string | null, chosen: Uf | null) => (uf && uf !== chosen ? `${PATH}?uf=${uf}` : PATH);

function Numbers({ read, view, uf }: { read: RadarStates; view: RadarView; uf: Uf | null }) {
  const totals = view.totals;
  if (!totals) {
    return <p className="text-text-muted m-0 text-sm">{t("radar.not_counted")}</p>;
  }
  const day = radarDay(read.countedOn);
  const people = read.year ? t("radar.people_source", { year: String(read.year) }) : undefined;
  return (
    <div className="grid [grid-template-columns:repeat(auto-fit,minmax(15rem,1fr))] gap-4">
      <NumberCard
        title={uf ? t("radar.lawyers_in", { state: nameOf(uf) }) : t("radar.lawyers_brazil")}
        value={whole(totals.lawyers)}
        line={day ? t("radar.lawyers_source", { day }) : undefined}
      />
      {totals.per100k !== null ? (
        <NumberCard title={t("radar.per_100k")} value={whole(totals.per100k)} line={people} />
      ) : null}
      {totals.peoplePerLawyer !== null ? (
        <NumberCard title={t("radar.people_per_lawyer")} value={whole(totals.peoplePerLawyer)} line={people} />
      ) : null}
    </div>
  );
}

function MapCard({ view, uf }: { view: RadarView; uf: Uf | null }) {
  const byUf = new Map(view.rows.map((row) => [row.uf, row]));
  const fillOf = (code: string) => {
    const shade = view.shadeOf[code as Uf];
    return shade === null || shade === undefined ? MAP_NONE : (MAP_SHADES[shade] ?? MAP_NONE);
  };
  const lineOf = (code: string) => {
    const row = byUf.get(code as Uf);
    if (!row) return nameOf(code);
    return row.per100k === null
      ? t("radar.state_line_no_people", { state: nameOf(code), lawyers: whole(row.lawyers) })
      : t("radar.state_line", { state: nameOf(code), value: whole(row.per100k) });
  };
  const bandLabel = (range: { from: number | null; to: number | null }) =>
    range.from === null
      ? t("radar.band_up_to", { to: whole(range.to ?? 0) })
      : range.to === null
        ? t("radar.band_from", { from: whole(range.from) })
        : t("radar.band_between", { from: whole(range.from), to: whole(range.to) });
  const legend: MapLegendItem[] = view.legend.map((band, index) => ({
    key: `band-${index}`,
    label: bandLabel(band),
    fill: MAP_SHADES[band.shade] ?? MAP_NONE,
  }));
  if (view.someUnestimated) legend.push({ key: "none", label: t("radar.band_no_people"), fill: MAP_NONE });
  const extremes = view.extremes
    ? t("radar.extremes", {
        top: nameOf(view.extremes.top.uf),
        topValue: whole(view.extremes.top.per100k ?? 0),
        bottom: nameOf(view.extremes.bottom.uf),
        bottomValue: whole(view.extremes.bottom.per100k ?? 0),
      })
    : "";
  return (
    <Card>
      <CardTitle icon={<MapTrifoldIcon size={22} />} hint={t("radar.map_hint")}>
        {t("radar.map_title")}
      </CardTitle>
      <BrazilMap
        summary={`${t("radar.map_summary")} ${extremes}`.trim()}
        fillOf={fillOf}
        titleOf={lineOf}
        hrefOf={(code) => hrefOf(code, uf)}
        selected={uf}
        line={uf ? lineOf(uf) : extremes}
        legend={legend}
      />
    </Card>
  );
}

function StatesCard({ rows, uf }: { rows: readonly RadarRow[]; uf: Uf | null }) {
  return (
    <Card aria-labelledby="radar-estados">
      <CardTitle icon={<RankingIcon size={22} />} hint={t("radar.states_hint")}>
        <span id="radar-estados">{t("radar.states_title")}</span>
      </CardTitle>
      {/* A phone keeps the state, its lawyers and the rate; the people join from the small tablet on. */}
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="text-text-muted border-grey-100 border-b text-left text-xs font-semibold">
            <th scope="col" className="py-2 pr-2">
              {t("radar.col_state")}
            </th>
            <th scope="col" className="py-2 pr-2 text-right">
              {t("radar.col_lawyers")}
            </th>
            <th scope="col" className="hidden py-2 pr-2 text-right sm:table-cell">
              {t("radar.col_people")}
            </th>
            <th scope="col" className="py-2 text-right">
              {t("radar.col_per_100k")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const chosen = row.uf === uf;
            return (
              <tr key={row.uf} className={cn("border-grey-100 border-b last:border-b-0", chosen && "bg-primary-tint")}>
                <th scope="row" className="py-2 pr-2 text-left font-normal">
                  <Link
                    href={hrefOf(row.uf, uf)}
                    scroll={false}
                    aria-current={chosen ? "true" : undefined}
                    className={cn("text-text-primary hover:underline", chosen && "font-semibold")}
                  >
                    {nameOf(row.uf)}
                  </Link>
                </th>
                <td className="py-2 pr-2 text-right tabular-nums">{whole(row.lawyers)}</td>
                <td className="hidden py-2 pr-2 text-right tabular-nums sm:table-cell">
                  {row.population === null ? (
                    <span className="text-text-muted">{t("radar.not_estimated")}</span>
                  ) : (
                    whole(row.population)
                  )}
                </td>
                <td className="py-2 text-right font-semibold tabular-nums">
                  {row.per100k === null ? null : whole(row.per100k)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

export default async function RadarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const uf = radarUfOf(query.uf);
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readRadar(claims).catch(() => null);
  const header = <PageHeader title={t("radar.title")} hint={t("radar.hint")} />;
  const tabs = <MarketingTabs current="radar" area={null} month={null} />;
  if (!read?.viewer.ok || !read.radar) {
    return (
      <>
        {header}
        {tabs}
        <CardFailed what={t("radar.what")} />
      </>
    );
  }
  const radar = read.radar;
  if (radar.states.length === 0) {
    return (
      <>
        {header}
        {tabs}
        <Card>
          <EmptyState icon={<MapTrifoldIcon size={28} />} title={t("radar.empty_title")} line={t("radar.empty_line")} />
        </Card>
      </>
    );
  }
  const view = radarView(radar, uf);
  const options = [
    { value: "", label: t("radar.state_all"), href: PATH },
    ...[...UFS]
      .sort((a, b) => nameOf(a).localeCompare(nameOf(b), "pt-BR"))
      .map((code) => ({ value: code, label: nameOf(code), href: `${PATH}?uf=${code}` })),
  ];
  return (
    <>
      {header}
      {tabs}
      <StateSelect label={t("radar.state")} value={uf ?? ""} options={options} />
      <Numbers read={radar} view={view} uf={uf} />
      {view.totals && view.totals.per100k === null ? (
        <p className="text-text-muted m-0 text-sm">{t("radar.people_waiting")}</p>
      ) : null}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <MapCard view={view} uf={uf} />
        <StatesCard rows={view.rows} uf={uf} />
      </div>
    </>
  );
}
