// The console opens on the platform's numbers (parity OP-004): the money of the subscriptions at the provider (what a
// month brings, what came in 30 days), the subscriptions, the firms and who of them entered, the people, the accounts
// with no firm and the open invitations, all counted at this read; the firms past due as a warning that opens their
// list; what happened in the platform in the last days (parity OP-035); and a way to each console. A number that opens
// a list counts what that list counts.
import { ArrowRightIcon, WarningIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { operatorWords as t, readPlatformNumbers, type PlatformNumbers } from "../../../domains/operador/index.ts";
import { currentClaims } from "../../../infra/session.ts";
import { Card, CardTitle } from "../../../ui/card.tsx";
import { CardFailed } from "../../../ui/card-failed.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { NumberCard } from "../../../ui/number-card.tsx";
import { PageHeader } from "../../../ui/page-header.tsx";
import { ProvisionalCard } from "./provisional-card.tsx";
import { UsageCard } from "./usage-card.tsx";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("overview.title") };

const MONEY = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "BRL" });
const reais = (cents: number) => MONEY.format(cents / 100);

const CONSOLES = [
  { href: "/admin/escritorios", name: "console.firms", line: "overview.go.firms" },
  { href: "/admin/contas", name: "console.accounts", line: "overview.go.accounts" },
  { href: "/admin/pedidos", name: "console.requests", line: "overview.go.requests" },
  { href: "/admin/convites", name: "console.invitations", line: "overview.go.invitations" },
  { href: "/admin/cobranca", name: "console.billing", line: "overview.go.billing" },
  { href: "/admin/modulos", name: "console.modules", line: "overview.go.modules" },
  { href: "/admin/ia", name: "console.ai", line: "overview.go.ai" },
  { href: "/admin/tribunais", name: "console.courts", line: "overview.go.courts" },
  { href: "/admin/calendario", name: "console.calendar", line: "overview.go.calendar" },
  { href: "/admin/avisos", name: "console.announcements", line: "overview.go.announcements" },
  { href: "/admin/conteudo", name: "console.content", line: "overview.go.content" },
  { href: "/admin/termos", name: "console.terms", line: "overview.go.terms" },
  { href: "/admin/trabalhos", name: "console.jobs", line: "overview.go.jobs" },
  { href: "/admin/auditoria", name: "console.trails", line: "overview.go.trails" },
  { href: "/admin/configuracoes", name: "console.settings", line: "overview.go.settings" },
] as const;

function Late({ count, what }: { count: number; what: "past_due" | "suspended" }) {
  if (count === 0) return null;
  const word = what === "past_due" ? "overview.late" : "overview.suspended";
  return (
    <Notice tone="warning" icon={<WarningIcon size={18} />}>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {count === 1 ? t(`${word}_one`) : t(word, { count })}
        <Link
          href={`/admin/escritorios?filtro=${what}`}
          className="text-primary hover:text-primary-strong text-sm font-semibold"
        >
          {t("overview.late_action")}
        </Link>
      </span>
    </Notice>
  );
}

const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", dateStyle: "short" });

/** Who asked for their account to be deleted and waits for an answer (parity OP-A18). */
function Requests({ count, due }: { count: number; due: string | null }) {
  if (count === 0 || !due) return null;
  const day = DAY.format(new Date(due));
  return (
    <Notice tone="warning" icon={<WarningIcon size={18} />}>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {count === 1 ? t("overview.requests_one", { day }) : t("overview.requests", { count, day })}
        <Link href="/admin/pedidos" className="text-primary hover:text-primary-strong text-sm font-semibold">
          {t("overview.requests_action")}
        </Link>
      </span>
    </Notice>
  );
}

function Numbers({ numbers: n }: { numbers: PlatformNumbers }) {
  return (
    <>
      <section aria-label={t("overview.money")} className="flex flex-col gap-2">
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberCard title={t("overview.monthly")} value={reais(n.monthly_cents)} line={t("overview.monthly_line")} />
          <NumberCard
            title={t("overview.received")}
            value={reais(n.received_cents)}
            line={t("overview.received_line")}
          />
        </div>
        {n.simulated > 0 ? (
          <p className="text-text-muted text-sm">
            {n.simulated === 1 ? t("overview.simulated_one") : t("overview.simulated", { count: n.simulated })}
          </p>
        ) : null}
      </section>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <NumberCard
          title={t("overview.firms")}
          value={n.firms}
          line={n.firms_new === 1 ? t("overview.firms_line_one") : t("overview.firms_line", { count: n.firms_new })}
          href="/admin/escritorios"
        />
        <NumberCard title={t("overview.entered")} value={n.firms_entered} line={t("overview.entered_line")} />
        <NumberCard title={t("overview.subscriptions")} value={n.active} line={t("overview.subscriptions_line")} />
        <NumberCard
          title={t("overview.people")}
          value={n.people}
          line={n.people_new === 1 ? t("overview.people_line_one") : t("overview.people_line", { count: n.people_new })}
        />
        <NumberCard
          title={t("overview.without_firm")}
          value={n.without_firm}
          line={t("overview.without_firm_line")}
          href="/admin/contas"
        />
        <NumberCard title={t("overview.invitations")} value={n.invitations} line={t("overview.invitations_line")} />
      </div>
    </>
  );
}

export default async function Overview() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readPlatformNumbers(claims).catch(() => null);
  return (
    <>
      <PageHeader title={t("overview.title")} hint={t("overview.hint")} />
      {read ? (
        <>
          <Late count={read.numbers.past_due} what="past_due" />
          <Late count={read.numbers.suspended} what="suspended" />
          <Requests count={read.numbers.data_requests} due={read.numbers.data_due} />
          <Numbers numbers={read.numbers} />
          <UsageCard days={read.usage} />
        </>
      ) : (
        <CardFailed title={t("overview.title")} what={t("overview.what")} />
      )}
      <Card>
        <CardTitle>{t("overview.consoles")}</CardTitle>
        <ul className="divide-grey-100 flex flex-col divide-y">
          {CONSOLES.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="hover:bg-grey-25 text-text-primary hover:text-text-primary -mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-3 no-underline"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-semibold">{t(item.name)}</span>
                  <span className="text-text-muted text-sm">{t(item.line)}</span>
                </span>
                <ArrowRightIcon size={18} aria-hidden className="text-text-muted shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <ProvisionalCard />
    </>
  );
}
