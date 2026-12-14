// What OneJur did for the firm (parity TR-049, TR-050; the plan of the controladoria, phase 2, 2026-11-09): the month's
// total, the 12 months of Brasília by family and kind with the hours a person would take, what a person approved and
// the test firm's acts apart, the pieces OneJur approved beside the OAB's recommendation, how it is counted, the
// spreadsheet, and, for who decides, the value of the hours and the firm's estimates. Never a person's measure.
import { BriefcaseIcon, CalculatorIcon, FileTextIcon, RobotIcon, TableIcon } from "@phosphor-icons/react/ssr";
import {
  familyRows,
  hoursSaid,
  readWorkPage,
  trabalhoHas,
  trabalhoWords as t,
  workTotals,
  type TrabalhoKey,
  type WorkPage,
} from "../../../../domains/trabalho/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { NumberCard } from "../../../../ui/number-card.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { EstimatesPanel, type EstimatesWords } from "./estimates-panel.tsx";

export const metadata = { title: t("work.title") };

const MONTH = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" });
const MONEY = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const k = (key: string) => (trabalhoHas(key) ? t(key as TrabalhoKey) : key);
const kindWord = (kind: string) => k(`work.kind.${kind}`);
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

function estimateWords(): EstimatesWords {
  return {
    title: t("work.estimates_title"),
    hint: t("work.estimates_hint"),
    open: t("work.estimates_open"),
    cost: t("work.estimates_cost"),
    costHint: t("work.estimates_cost_hint"),
    defaultLine: t("work.estimates_default", { minutes: "{minutes}" }),
    save: t("work.estimates_save"),
    saved: t("work.estimates_saved"),
    working: t("work.working"),
    back: t("work.back"),
    failed: t("error.failed"),
    errors: Object.fromEntries(
      ["not_allowed", "not_in_visit", "no_firm", "minutes_invalid", "cost_invalid", "kind_unknown", "invalid"].map(
        (code) => [code, t(`error.${code}` as TrabalhoKey)],
      ),
    ),
  };
}

function MonthTable({ page }: { page: WorkPage }) {
  const rows = familyRows(page);
  const totals = workTotals(page);
  return (
    <Card>
      <CardTitle icon={<TableIcon size={22} aria-hidden />}>{t("work.table_title")}</CardTitle>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="text-text-muted text-xs">
              <th scope="col" className="py-2 pr-3 text-left font-semibold">
                {t("work.col_kind")}
              </th>
              {page.months.map((month) => (
                <th key={month} scope="col" className="px-1 py-2 text-right font-semibold tabular-nums">
                  {MONTH.format(new Date(`${month}T12:00:00Z`))}
                </th>
              ))}
            </tr>
          </thead>
          {rows.map((row) => (
            <tbody key={row.family} className="border-grey-100 border-t">
              <tr>
                <th scope="row" className="text-text-primary py-2 pr-3 text-left font-semibold">
                  {k(`work.family.${row.family}`)}
                </th>
                {row.acts.map((acts, index) => (
                  <td
                    key={page.months[index]}
                    className="text-text-primary px-1 py-2 text-right font-semibold tabular-nums"
                  >
                    {acts || ""}
                  </td>
                ))}
              </tr>
              {row.kinds.map((item) => (
                <tr key={item.kind.kind}>
                  <th scope="row" className="text-text-secondary-dark py-1 pr-3 pl-3 text-left font-normal">
                    {kindWord(item.kind.kind)}
                  </th>
                  {item.acts.map((acts, index) => (
                    <td key={page.months[index]} className="text-text-secondary-dark px-1 py-1 text-right tabular-nums">
                      {acts || ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
          <tfoot className="border-grey-200 border-t-2">
            <tr>
              <th scope="row" className="text-text-primary py-2 pr-3 text-left font-bold">
                {t("work.total")}
              </th>
              {totals.acts.map((acts, index) => (
                <td key={page.months[index]} className="text-text-primary px-1 py-2 text-right font-bold tabular-nums">
                  {acts}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="text-text-muted py-1 pr-3 text-left font-normal">
                {t("work.hours_row")}
              </th>
              {totals.minutes.map((minutes, index) => (
                <td key={page.months[index]} className="text-text-muted px-1 py-1 text-right tabular-nums">
                  {minutes ? hoursSaid(minutes) : ""}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <a className="text-primary self-start text-sm font-semibold" href="/api/trabalho/planilha" download>
        {t("work.sheet")}
      </a>
    </Card>
  );
}

export default async function WorkPageView() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readWorkPage(claims).catch(() => null);
  const header = <PageHeader title={t("work.title")} hint={t("work.hint")} aside={<LiveLine words={liveWords()} />} />;
  const page = read?.viewer.ok ? read.page : null;
  if (!page) {
    return (
      <>
        {header}
        <CardFailed what={t("work.what")} />
      </>
    );
  }
  const totals = workTotals(page);
  const last = page.months.length - 1;
  const assisted = sum(totals.assisted);
  const tests = sum(totals.tests);
  const pieces = sum(page.kinds.find((kind) => kind.kind === "lawsuits.piece_approved")?.acts ?? []);
  const anything = sum(totals.acts) + assisted > 0;
  return (
    <>
      {header}
      {anything ? (
        <>
          <NumberCard
            title={t("work.month_total")}
            value={totals.acts[last] ?? 0}
            line={[
              t("work.acts_line", { acts: totals.acts[last] ?? 0, hours: hoursSaid(totals.minutes[last] ?? 0) }),
              totals.cents ? t("work.value_line", { value: MONEY.format((totals.cents[last] ?? 0) / 100) }) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          />
          <MonthTable page={page} />
          {pieces > 0 ? (
            <Card>
              <CardTitle icon={<FileTextIcon size={22} aria-hidden />}>{t("work.pieces_title")}</CardTitle>
              <p className="text-text-primary text-sm">{t("work.pieces_line", { count: pieces })}</p>
              <p className="text-text-muted text-xs">{t("work.pieces_note")}</p>
            </Card>
          ) : null}
          {assisted > 0 || tests > 0 ? (
            <Card>
              <CardTitle icon={<BriefcaseIcon size={22} aria-hidden />}>{t("work.assisted_title")}</CardTitle>
              {assisted > 0 ? (
                <p className="text-text-primary text-sm">{t("work.assisted_line", { count: assisted })}</p>
              ) : null}
              {tests > 0 ? <p className="text-text-muted text-sm">{t("work.tests_line", { count: tests })}</p> : null}
            </Card>
          ) : null}
        </>
      ) : (
        <Card>
          <EmptyState
            icon={<RobotIcon size={32} aria-hidden />}
            title={t("work.empty_title")}
            line={t("work.empty_line")}
          />
        </Card>
      )}
      <Card>
        <CardTitle icon={<CalculatorIcon size={22} aria-hidden />}>{t("work.how_title")}</CardTitle>
        <p className="text-text-secondary-dark text-sm">{t("work.how")}</p>
      </Card>
      {page.decides ? (
        <EstimatesPanel
          kinds={page.kinds
            .filter((kind) => sum(kind.acts) + sum(kind.assisted) > 0 || kind.firm_minutes !== null)
            .map((kind) => ({
              kind: kind.kind,
              label: kindWord(kind.kind),
              defaultMinutes: Number(kind.default_minutes),
              firmMinutes: kind.firm_minutes === null ? null : Number(kind.firm_minutes),
            }))}
          costCents={page.cost_cents}
          words={estimateWords()}
        />
      ) : null}
      <LiveTopics topics={["ledger"]} />
    </>
  );
}
