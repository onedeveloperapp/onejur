// "Valores em atraso" on the Hoje (FI-079), drawn from what the books' read gave it: how many bills to receive are past
// their day, how much they still owe, the day of the oldest and the two oldest, with the way to the bills. Only to who
// reads the books: the page does not draw it otherwise. A read that failed is the page's CardFailed, never a zero.
import { WarningCircleIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Card, CardTitle } from "../../../ui/card.tsx";
import { money } from "./money.ts";
import { brDay, type Overdue } from "./relatorios.ts";
import { t } from "./words.ts";

export function OverdueCard({ overdue }: { overdue: Overdue }) {
  return (
    <Card>
      <CardTitle
        icon={<WarningCircleIcon size={22} aria-hidden />}
        hint={t("rel.overdue.hint")}
        aside={overdue.count > 0 ? money(overdue.cents) : undefined}
      >
        {t("rel.overdue.title")}
      </CardTitle>
      {overdue.count === 0 ? (
        <p className="text-text-secondary-dark text-sm">{t("rel.overdue.none")}</p>
      ) : (
        <>
          <p className="text-text-primary text-sm">
            {[
              overdue.count === 1 ? t("rel.overdue.count_one") : t("rel.overdue.count_many", { count: overdue.count }),
              overdue.oldest ? t("rel.overdue.oldest", { day: brDay(overdue.oldest) }) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <ul className="flex flex-col gap-1.5 text-sm">
            {overdue.first.map((bill) => (
              <li key={bill.id} className="flex items-baseline justify-between gap-3">
                <span className="text-text-primary min-w-0 truncate">
                  {[
                    bill.counterparty ?? bill.description ?? t("rel.overdue.someone"),
                    bill.caseNumber ? t("rel.overdue.case", { number: bill.caseNumber }) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span className="text-text-muted shrink-0 text-xs tabular-nums">
                  {money(bill.cents)} · {brDay(bill.dueOn)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <Link className="text-primary self-start text-sm font-semibold" href="/financeiro/contas">
        {t("rel.overdue.open")}
      </Link>
    </Card>
  );
}
