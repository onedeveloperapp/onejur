// The forensic calendars the operator owes (parity TB-A05, OP-044): each state court with lawsuits in course and a year
// nobody checked against the court's act (the current one, and the next from November), each opening its year in
// /admin/calendario. Shown on the courts' console and on the calendar's, and only while something is owed: the weekly
// e-mail (calendar_missing) points here.
import { WarningIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { tribunaisWords as t, type CalendarOwed } from "../../../../domains/tribunais/index.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";

export function calendarHref(court: string, year: number): string {
  return `/admin/calendario?${new URLSearchParams({ tribunal: court, ano: String(year) }).toString()}`;
}

export function OwedCard({ owed }: { owed: CalendarOwed[] }) {
  if (owed.length === 0) return null;
  return (
    <Card>
      <CardTitle icon={<WarningIcon size={22} aria-hidden />} hint={t("console.owed_hint")}>
        {t("console.owed_title")}
      </CardTitle>
      <ul className="flex flex-col gap-1.5 text-sm">
        {owed.map((one) => (
          <li key={`${one.court}-${one.year}`}>
            <Link href={calendarHref(one.court, one.year)} className="text-primary hover:text-primary-strong">
              {one.lawsuits === 1
                ? t("console.owed_line_one", { court: one.court, year: one.year })
                : t("console.owed_line", { court: one.court, year: one.year, count: one.lawsuits })}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
