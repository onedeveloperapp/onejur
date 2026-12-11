// What happened in the platform in the last days (parity OP-035): each event with how many times, how many of them in
// the last seven days, how many OneJur did by itself and what a test did apart, the most frequent first. Nothing of
// anyone is in it. Folded once a day.
import { ChartBarIcon } from "@phosphor-icons/react/ssr";
import {
  operatorWords as t,
  usageName,
  usageTotals,
  USAGE_DAYS,
  type UsageDay,
  type UsageTotal,
} from "../../../domains/operador/index.ts";
import { Card, CardTitle } from "../../../ui/card.tsx";
import { EmptyState } from "../../../ui/empty-state.tsx";

/** "3 em 7 dias · 2 pelo OneJur · 1 de teste, fora da conta": only what there is to say. */
function lineOf(one: UsageTotal): string {
  return [
    t("usage.week", { count: one.week }),
    one.byOneJur > 0 ? t("usage.by_onejur", { count: one.byOneJur }) : null,
    one.tests > 0 ? t("usage.tests", { count: one.tests }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function UsageCard({ days }: { days: UsageDay[] }) {
  const totals = usageTotals(days);
  const most = Math.max(0, ...totals.map((one) => one.total));
  return (
    <Card>
      <CardTitle icon={<ChartBarIcon size={22} aria-hidden />} hint={t("usage.hint")}>
        {t("usage.title", { days: USAGE_DAYS })}
      </CardTitle>
      {totals.length === 0 ? (
        <EmptyState
          icon={<ChartBarIcon size={32} aria-hidden />}
          title={t("usage.empty", { days: USAGE_DAYS })}
          line={t("usage.empty_line")}
        />
      ) : (
        <ul className="flex flex-col">
          {totals.map((one) => (
            <li
              key={one.kind}
              className="border-grey-100 flex flex-col gap-1.5 border-t py-2.5 first:border-t-0 first:pt-0"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-text-primary text-sm font-semibold break-words">
                    {usageName(one.kind, one.description)}
                  </span>
                  <span className="text-text-muted text-xs">{lineOf(one)}</span>
                </span>
                <span className="text-text-primary-dark text-lg font-bold tabular-nums">{one.total}</span>
              </div>
              <span aria-hidden className="bg-grey-50 h-1.5 overflow-hidden rounded-full">
                <span
                  className="bg-primary block h-full rounded-full"
                  style={{ width: most > 0 ? `${Math.max(1, (one.total * 100) / most)}%` : "0" }}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
