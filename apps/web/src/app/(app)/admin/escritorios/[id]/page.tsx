// The dossier of one firm (parity OP-008, OP-010, OP-011): its account (the plan, where it comes from, until when, the
// seats, the test mark, and whether its simulators are on, which only the operator decides since 2026-12-16), its team
// with each person's account facts, its open invitations and its modules, each module given or taken and the test mark
// and the simulators set with a note that goes to the trail. Whether the firm lets the support in, and the support's
// last request (OP-019), asked here with its reason when it does not; each person's menu (OP-013) enters
// as them (OP-017), zeroes their second factor (OP-015) or blocks the account (OP-014), never another operator's. What
// the firm pays, with the courtesy given or ended (ID-056). Its AI in the month, by day, with the share of the quota
// its plan includes (IA-071, D7). What it paid, who of it signs in and how its OneJur runs (OP-008, OP-009), with the
// suspension of its subscription (OP-032). The account, never what the firm keeps (D43). Each part that is not the
// account is a read of its own, failing alone. What is owed comes first: what stopped in the firm's OneJur across the
// top, and, for a firm with no module yet (every firm starts with none), the modules with "Dar o módulo" in sight, the
// operator's next step; taking a module away stays in its "⋯".
import {
  CpuIcon,
  MoneyIcon,
  PulseIcon,
  SignInIcon,
  DotsThreeIcon,
  PuzzlePieceIcon,
  ReceiptIcon,
  UserListIcon,
  WalletIcon,
  EnvelopeSimpleIcon,
} from "@phosphor-icons/react/ssr";
import { formatOab } from "@onejur/fields";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import {
  operatorRefusals,
  operatorWords as t,
  type FirmModule,
  type FirmOperation,
  readBillingPlans,
  readFirmAccess,
  readFirmAccount,
  readFirmMoney,
  readFirmModules,
  readFirmOperation,
  type FirmAccount,
  type FirmPerson,
} from "../../../../../domains/operador/index.ts";
import { dollars, everyDay, iaWords, reais, readFirmAiMonth } from "../../../../../domains/ia/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { isProduction } from "../../../../../infra/stand-in.ts";
import { ActsMenu, ConfirmButton, type ActsWords, type MenuAct, type MenuLink } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { DayBars } from "../../../../../ui/day-bars.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { Skeleton } from "../../../../../ui/skeleton.tsx";
import {
  endCourtesyAction,
  giveCourtesyAction,
  openVisitAction,
  requestAccessAction,
  resetFactorsAction,
  setBlockedAction,
  setModuleAction,
  setStandInsAction,
  setTestAction,
  suspendAction,
} from "./actions.ts";
import { LOCALE } from "@onejur/content";

const DAY = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const day = (value: string | Date) => DAY.format(new Date(value));
const TIME = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const MENU_ICON = <DotsThreeIcon size={22} weight="bold" aria-hidden />;
const NOTE = { label: t("dossier.note"), hint: t("dossier.note_hint"), minLength: 8, maxLength: 500 };
const CODES = [
  "note_invalid",
  "module_coming_soon",
  "module_not_found",
  "firm_not_found",
  "reason_invalid",
  "visit_self",
  "visit_operator",
  "visit_no_firm",
  "support_not_authorized",
  "request_reason_invalid",
  "support_already_allowed",
  "act_self",
  "act_operator",
  "person_not_found",
  "plan_not_found",
  "until_invalid",
  "subscribed",
  "no_subscription",
  "stand_ins_in_production",
];
const ASK = {
  label: t("dossier.request_reason"),
  hint: t("dossier.request_reason_hint"),
  minLength: 8,
  maxLength: 300,
};
const REASON = {
  label: t("dossier.visit_reason"),
  hint: t("dossier.visit_reason_hint"),
  minLength: 8,
  maxLength: 500,
};

function actsWords(): ActsWords {
  return {
    back: t("dossier.back_dialog"),
    confirm: t("dossier.confirm"),
    save: t("dossier.save"),
    working: t("dossier.working"),
    failed: t("error.failed"),
    errors: operatorRefusals(CODES),
  };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const claims = UUID.test(id) ? await currentClaims() : null;
  const read = claims ? await readFirmAccount(claims, id).catch(() => null) : null;
  return { title: read?.account?.name ?? t("console.firms") };
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-text-muted text-sm">{label}</dt>
      <dd className="text-text-primary">{children}</dd>
    </div>
  );
}

/** Where the support's last request stands, while the firm does not let the support in. */
function requestLine(account: FirmAccount): string | null {
  const asked = account.support_request;
  if (account.support || !asked) return null;
  if (!asked.closed_at) {
    const at = new Date(asked.requested_at);
    return t("dossier.request_open", { day: day(at), time: TIME.format(at) });
  }
  if (asked.outcome === "declined") {
    const at = new Date(asked.closed_at);
    return t("dossier.request_declined", { day: day(at), time: TIME.format(at) });
  }
  return null;
}

function AccountCard({ account }: { account: FirmAccount }) {
  const e = account.entitlement;
  const asked = requestLine(account);
  const waiting = Boolean(account.support_request && !account.support_request.closed_at);
  const seatsMax = typeof e?.limits.assentos_max === "number" ? e.limits.assentos_max : null;
  const test = e?.test_since ?? null;
  const standIns = account.stand_ins_since;
  // Production never honours a stand-in: the switch is only said there, and only turned off.
  const production = isProduction();
  return (
    <Card>
      <CardTitle icon={<WalletIcon size={22} aria-hidden />}>{t("dossier.account")}</CardTitle>
      <dl className="grid gap-4 sm:grid-cols-2">
        <Fact label={t("dossier.plan")}>{e?.plan_name ?? t("dossier.no_plan")}</Fact>
        {e ? <Fact label={t("dossier.source")}>{t(`source.${e.source}`)}</Fact> : null}
        <Fact label={t("dossier.until")}>{e?.valid_until ? day(e.valid_until) : t("dossier.no_end")}</Fact>
        {seatsMax !== null ? (
          <Fact label={t("dossier.seats")}>
            {t("dossier.seats_value", { used: account.people.length + account.invitations.length, max: seatsMax })}
          </Fact>
        ) : null}
        <Fact label={t("dossier.test")}>{test ? t("dossier.test_on", { day: day(test) }) : t("dossier.test_off")}</Fact>
        <Fact label={t("dossier.stand_ins")}>
          {standIns ? t("dossier.stand_ins_on", { day: day(standIns) }) : t("dossier.stand_ins_off")}
          {production ? (
            <span className="text-text-muted block text-sm">{t("dossier.stand_ins_production")}</span>
          ) : null}
        </Fact>
        <Fact label={t("dossier.support")}>
          {account.support
            ? t("dossier.support_on", {
                day: day(account.support.until),
                time: TIME.format(new Date(account.support.until)),
              })
            : t("dossier.support_off")}
          {asked ? <span className="text-text-muted block text-sm">{asked}</span> : null}
        </Fact>
      </dl>
      <div className="flex flex-wrap gap-3">
        <ConfirmButton
          act={{
            key: test ? "unmark-test" : "mark-test",
            label: test ? t("dossier.unmark_test") : t("dossier.mark_test"),
            title: test
              ? t("dossier.unmark_test_title", { name: account.name })
              : t("dossier.mark_test_title", { name: account.name }),
            line: test ? t("dossier.unmark_test_line") : t("dossier.mark_test_line"),
            note: NOTE,
            run: setTestAction.bind(null, account.id, !test),
          }}
          words={actsWords()}
        />
        {production && !standIns ? null : (
          <ConfirmButton
            act={{
              key: standIns ? "stand-ins-off" : "stand-ins-on",
              label: standIns ? t("dossier.stand_ins_turn_off") : t("dossier.stand_ins_turn_on"),
              title: standIns
                ? t("dossier.stand_ins_off_title", { name: account.name })
                : t("dossier.stand_ins_on_title", { name: account.name }),
              line: standIns ? t("dossier.stand_ins_off_line") : t("dossier.stand_ins_on_line"),
              note: NOTE,
              run: setStandInsAction.bind(null, account.id, !standIns),
            }}
            words={actsWords()}
          />
        )}
        {account.support ? null : (
          <ConfirmButton
            act={{
              key: "request-support",
              label: waiting ? t("dossier.request_again") : t("dossier.request"),
              title: t("dossier.request_title", { name: account.name }),
              line: t("dossier.request_line"),
              note: ASK,
              run: requestAccessAction.bind(null, account.id),
            }}
            words={actsWords()}
          />
        )}
      </div>
    </Card>
  );
}

const MONEY = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "BRL" });
const COURTESY_DAYS = [30, 90, 365, 0] as const;

/**
 * What the firm pays (parity ID-056): its subscription at the provider, where it stands, and the operator's courtesy,
 * given with a plan and a span, or ended, each with a note for the trail. A firm that pays at the provider gets no
 * courtesy, so the act is not offered and the reason is said.
 */
async function BillingCard({ account }: { account: FirmAccount }) {
  const claims = await currentClaims();
  const plans = claims
    ? await readBillingPlans(claims)
        .then((read) => read.plans)
        .catch(() => null)
    : null;
  const { subscription: sub, courtesy } = account.billing;
  const nameOf = (key: string) => plans?.find((plan) => plan.key === key)?.name ?? key;
  const options = (plans ?? []).flatMap((plan) =>
    COURTESY_DAYS.map((days) => ({
      value: `${plan.key}:${days}`,
      label:
        days > 0
          ? t("dossier.courtesy_option", { plan: plan.name, days })
          : t("dossier.courtesy_option_open", { plan: plan.name }),
    })),
  );
  return (
    <Card>
      <CardTitle icon={<ReceiptIcon size={22} aria-hidden />} hint={t("dossier.billing_hint")}>
        {t("dossier.billing")}
      </CardTitle>
      <dl className="grid gap-4 sm:grid-cols-2">
        <Fact label={t("dossier.sub")}>
          {sub ? (
            <>
              <span className="flex flex-wrap gap-2">
                <Chip tone={sub.status === "active" ? "success" : sub.status === "past_due" ? "error" : "warning"}>
                  {t(`dossier.sub_state.${sub.status}`)}
                </Chip>
                {sub.suspended_at ? <Chip tone="error">{t("dossier.sub_suspended_chip")}</Chip> : null}
              </span>
              <span className="mt-1 block">
                {t("dossier.sub_value", {
                  plan: nameOf(sub.plan_key),
                  value: MONEY.format(sub.value_cents / 100),
                  cycle: t(`dossier.cycle.${sub.cycle}`),
                  method: t(`dossier.method.${sub.method}`),
                })}
              </span>
              {sub.cancel_at ? (
                <span className="text-text-muted block text-sm">
                  {t("dossier.sub_cancel_at", { day: day(`${sub.cancel_at}T12:00:00Z`) })}
                </span>
              ) : sub.paid_through ? (
                <span className="text-text-muted block text-sm">
                  {t("dossier.sub_paid_through", { day: day(`${sub.paid_through}T12:00:00Z`) })}
                </span>
              ) : null}
              {sub.suspended_at ? (
                <span className="text-text-muted block text-sm">
                  {t("dossier.sub_suspended", { day: day(sub.suspended_at), note: sub.suspended_note ?? "" })}
                </span>
              ) : null}
              {sub.coupon_code ? (
                <span className="text-text-muted block text-sm">
                  {t("dossier.sub_coupon", { code: sub.coupon_code })}
                </span>
              ) : null}
              {sub.provider === "fake" ? (
                <span className="text-text-muted block text-sm">{t("dossier.sub_simulated")}</span>
              ) : null}
            </>
          ) : (
            t("dossier.sub_none")
          )}
        </Fact>
        <Fact label={t("dossier.courtesy")}>
          {courtesy ? (
            <>
              {t("dossier.courtesy_value", {
                plan: nameOf(courtesy.plan_key),
                until: courtesy.until
                  ? t("dossier.courtesy_until", { day: day(courtesy.until) })
                  : t("dossier.courtesy_no_end"),
              })}
              <span className="text-text-muted block text-sm">
                {t("dossier.courtesy_note", { day: day(courtesy.given_at), note: courtesy.note })}
              </span>
            </>
          ) : (
            t("dossier.courtesy_none")
          )}
        </Fact>
      </dl>
      {sub ? (
        <>
          <p className="text-text-muted text-sm">{t("dossier.courtesy_blocked")}</p>
          {sub.status === "checkout" ? null : (
            <div className="flex flex-wrap gap-3">
              <ConfirmButton
                act={{
                  key: sub.suspended_at ? "resume" : "suspend",
                  label: t(sub.suspended_at ? "dossier.resume" : "dossier.suspend"),
                  title: t(sub.suspended_at ? "dossier.resume_title" : "dossier.suspend_title", { name: account.name }),
                  line: t(sub.suspended_at ? "dossier.resume_line" : "dossier.suspend_line"),
                  note: NOTE,
                  run: suspendAction.bind(null, account.id, !sub.suspended_at),
                }}
                words={actsWords()}
              />
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-wrap gap-3">
          {options.length > 0 ? (
            <ConfirmButton
              act={{
                key: "give-courtesy",
                label: courtesy ? t("dossier.change_courtesy") : t("dossier.give_courtesy"),
                title: t("dossier.give_courtesy_title", { name: account.name }),
                line: t("dossier.give_courtesy_line"),
                choose: { label: t("dossier.courtesy_choose"), options, value: options[0]!.value },
                note: NOTE,
                run: giveCourtesyAction.bind(null, account.id),
              }}
              words={actsWords()}
            />
          ) : null}
          {courtesy ? (
            <ConfirmButton
              act={{
                key: "end-courtesy",
                label: t("dossier.end_courtesy"),
                title: t("dossier.end_courtesy_title", { name: account.name }),
                line: t("dossier.end_courtesy_line"),
                note: NOTE,
                run: endCourtesyAction.bind(null, account.id),
              }}
              words={actsWords()}
            />
          ) : null}
        </div>
      )}
    </Card>
  );
}

/** A day the database wrote with no hour, at noon so no time zone moves it. */
const dateOnly = (iso: string) => day(`${iso.slice(0, 10)}T12:00:00Z`);

/** What the firm paid OneJur (parity OP-008): received, given back, and its last charges behind a line. */
async function MoneyCard({ firm }: { firm: string }) {
  const claims = await currentClaims();
  const money = claims ? await readFirmMoney(claims, firm).catch(() => null) : null;
  if (!money) return <CardFailed title={t("dossier.money")} what={t("dossier.money_what")} />;
  return (
    <Card>
      <CardTitle icon={<MoneyIcon size={22} aria-hidden />}>{t("dossier.money")}</CardTitle>
      {money.invoices.length === 0 ? (
        <EmptyState icon={<ReceiptIcon size={32} aria-hidden />} title={t("dossier.money_none")} />
      ) : (
        <>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Fact label={t("dossier.received")}>{MONEY.format(money.received_cents / 100)}</Fact>
            {money.returned_cents > 0 ? (
              <Fact label={t("dossier.returned")}>{MONEY.format(money.returned_cents / 100)}</Fact>
            ) : null}
          </dl>
          <details>
            <summary className="text-primary-strong w-fit cursor-pointer text-sm font-semibold">
              {t("dossier.invoices_show")}
            </summary>
            <ul className="mt-3 flex flex-col">
              {money.invoices.map((invoice, i) => (
                <li
                  key={i}
                  className="border-grey-100 flex items-center justify-between gap-3 border-t py-2.5 first:border-t-0"
                >
                  <span className="flex flex-col">
                    <span className="text-text-primary font-semibold">{MONEY.format(invoice.value_cents / 100)}</span>
                    <span className="text-text-muted text-sm">
                      {[
                        invoice.paid_on
                          ? t("dossier.invoice_paid", { day: dateOnly(invoice.paid_on) })
                          : t("dossier.invoice_due", { day: dateOnly(invoice.due_date) }),
                        invoice.method ? t(`dossier.method.${invoice.method}`) : null,
                        invoice.simulated ? t("dossier.invoice_simulated") : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <Chip tone={INVOICE_TONE[invoice.status]}>{t(`dossier.invoice_state.${invoice.status}`)}</Chip>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </Card>
  );
}

const INVOICE_TONE = {
  pending: "neutral",
  paid: "success",
  overdue: "error",
  refunded: "warning",
  chargeback: "error",
  canceled: "neutral",
} as const;

/** The entries of the team in thirty days, the legal texts it accepted and the support's visits (parity OP-008). */
async function AccessCard({ firm }: { firm: string }) {
  const claims = await currentClaims();
  const access = claims ? await readFirmAccess(claims, firm).catch(() => null) : null;
  if (!access) return <CardFailed title={t("dossier.access")} what={t("dossier.access_what")} />;
  const entered = access.entries.filter((person) => person.count > 0);
  const total = entered.reduce((sum, person) => sum + person.count, 0);
  return (
    <Card>
      <CardTitle icon={<SignInIcon size={22} aria-hidden />} hint={t("dossier.access_hint")}>
        {t("dossier.access")}
      </CardTitle>
      <div className="flex flex-col gap-1">
        <p className="text-text-primary font-semibold">
          {total === 0
            ? t("dossier.entries_none")
            : total === 1
              ? t("dossier.entries_one")
              : t("dossier.entries", { count: total })}
        </p>
        <ul className="flex flex-col">
          {entered.map((person) => (
            <li key={person.name} className="flex justify-between gap-3 py-1 text-sm">
              <span className="text-text-primary min-w-0 truncate">{person.name}</span>
              <span className="text-text-muted shrink-0">
                {t("dossier.entry_line", { count: person.count, day: day(person.last!) })}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="border-grey-100 flex flex-col gap-1 border-t pt-4">
        <p className="text-text-primary font-semibold">{t("dossier.terms")}</p>
        {access.terms.length === 0 ? (
          <p className="text-text-muted text-sm">{t("dossier.terms_none")}</p>
        ) : (
          access.terms.map((term) => (
            <p key={term.name} className="flex justify-between gap-3 text-sm">
              <span className="text-text-primary">{t("dossier.term", { name: term.name, version: term.version })}</span>
              <span className="text-text-muted shrink-0">
                {t("dossier.term_accepted", { count: term.accepted, people: access.people })}
              </span>
            </p>
          ))
        )}
      </div>
      <div className="border-grey-100 flex flex-col gap-2 border-t pt-4">
        <p className="text-text-primary font-semibold">{t("dossier.visits")}</p>
        {access.visits.length === 0 ? (
          <p className="text-text-muted text-sm">{t("dossier.visits_none")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {access.visits.map((visit) => (
              <li key={visit.at} className="flex flex-col text-sm">
                <span className="text-text-primary">
                  {t("dossier.visit_row", { operator: visit.operator ?? "", person: visit.person ?? "" })}
                </span>
                <span className="text-text-muted">
                  {[
                    day(visit.at),
                    TIME.format(new Date(visit.at)),
                    visit.ended_at ? null : t("dossier.visit_live"),
                    visit.reason,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

/** What stopped in the firm's OneJur and the operator can put right (dead work, notices that failed), one line each. */
function operationWrong(o: FirmOperation): string[] {
  return [
    o.dead > 0 ? (o.dead === 1 ? t("dossier.dead_one") : t("dossier.dead", { count: o.dead })) : null,
    o.notices_failed > 0
      ? o.notices_failed === 1
        ? t("dossier.failed_one")
        : t("dossier.failed", { count: o.notices_failed })
      : null,
  ].filter((line): line is string => line !== null);
}

/** How the firm's OneJur runs (parity OP-009): what stopped first, then what it uses of its plan and its connections. */
function OperationCard({ o }: { o: FirmOperation }) {
  const wrong = operationWrong(o);
  const states = (["error", "expired", "pending", "connected"] as const).filter((state) => o.connections[state]);
  return (
    <Card>
      <CardTitle icon={<PulseIcon size={22} aria-hidden />} hint={t("dossier.operation_hint")}>
        {t("dossier.operation")}
      </CardTitle>
      {wrong.length > 0 ? (
        <Notice tone="warning">
          {wrong.join(" · ")}{" "}
          <Link href="/admin/trabalhos" className="text-primary hover:text-primary-strong font-semibold">
            {t("console.jobs")}
          </Link>
        </Notice>
      ) : (
        <p className="text-text-muted text-sm">{t("dossier.operation_ok")}</p>
      )}
      <dl className="grid gap-4 sm:grid-cols-2">
        <Fact label={t("dossier.use_areas")}>
          {o.areas_max === null
            ? t("dossier.use_free", { used: o.areas })
            : t("dossier.use_of", { used: o.areas, max: o.areas_max })}
        </Fact>
        <Fact label={t("dossier.use_ai")}>
          {o.ai_share === null ? t("dossier.use_no_quota") : t("dossier.use_share", { percent: o.ai_share })}
        </Fact>
        <Fact label={t("dossier.connections")}>
          {states.length === 0
            ? t("dossier.connections_none")
            : states
                .map((state) =>
                  o.connections[state] === 1
                    ? t(`dossier.connection.${state}_one`)
                    : t(`dossier.connection.${state}`, { count: o.connections[state]! }),
                )
                .join(" · ")}
        </Fact>
      </dl>
    </Card>
  );
}

function personFacts(person: FirmPerson): string[] {
  const facts = [
    person.factors === 0
      ? t("dossier.no_factor")
      : person.factors === 1
        ? t("dossier.factor_one")
        : t("dossier.factors", { count: person.factors }),
    person.registrations.length > 0
      ? person.registrations.map((registration) => formatOab(registration)).join(", ")
      : t("dossier.no_oab"),
    person.last_sign_in_at ? t("dossier.last", { day: day(person.last_sign_in_at) }) : t("dossier.never"),
  ];
  if (!person.confirmed) facts.push(t("dossier.unconfirmed"));
  if (person.banned_until) facts.push(blockedFact(person.banned_until));
  return facts;
}

/** A ban with no end is written by the login service as a hundred years: said as blocked, never as a date. */
function blockedFact(until: string): string {
  const years = (new Date(until).getTime() - Date.now()) / (365.25 * 24 * 3600 * 1000);
  return years > 50 ? t("dossier.blocked") : t("dossier.banned", { day: day(until) });
}

/** What the operator may do to one person of the firm: never to another operator (nor to themself, never a member). */
function personActs(account: FirmAccount, person: FirmPerson): (MenuAct | MenuLink)[] {
  if (person.operator) return [];
  const name = person.name ?? person.email ?? "";
  const acts: (MenuAct | MenuLink)[] = [];
  if (account.support) {
    acts.push({
      key: `visit-${person.user_id}`,
      label: t("dossier.visit"),
      title: t("dossier.visit_title", { name }),
      line: t("dossier.visit_line"),
      note: REASON,
      run: openVisitAction.bind(null, person.user_id),
      after: "/inicio",
    });
  }
  if (person.factors > 0) {
    acts.push({
      key: `reset-${person.user_id}`,
      label: t("dossier.reset"),
      title: t("dossier.reset_title", { name }),
      line: t("dossier.reset_line"),
      note: NOTE,
      run: resetFactorsAction.bind(null, account.id, person.user_id),
      outcome: { title: t("dossier.reset_done", { name }), line: t("dossier.reset_done_line") },
    });
  }
  const blocked = Boolean(person.banned_until);
  acts.push({
    key: `${blocked ? "unblock" : "block"}-${person.user_id}`,
    label: blocked ? t("dossier.unblock") : t("dossier.block"),
    title: blocked ? t("dossier.unblock_title", { name }) : t("dossier.block_title", { name }),
    line: blocked ? t("dossier.unblock_line") : t("dossier.block_line"),
    note: NOTE,
    run: setBlockedAction.bind(null, account.id, person.user_id, !blocked),
    outcome: blocked
      ? { title: t("dossier.unblock_done", { name }), line: t("dossier.unblock_done_line") }
      : { title: t("dossier.block_done", { name }), line: t("dossier.block_done_line") },
  });
  acts.push({
    key: `delete-${person.user_id}`,
    label: t("deletion.menu"),
    href: `/admin/contas/${person.user_id}/excluir?de=/admin/escritorios/${account.id}`,
  });
  return acts;
}

function TeamCard({ account }: { account: FirmAccount }) {
  return (
    <Card>
      <CardTitle icon={<UserListIcon size={22} aria-hidden />} aside={String(account.people.length)}>
        {t("dossier.team")}
      </CardTitle>
      <ul className="flex flex-col">
        {account.people.map((person) => (
          <li
            key={person.user_id}
            className="border-grey-100 flex items-start gap-3 border-t py-3 first:border-t-0 first:pt-0"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-text-primary font-semibold">{person.name ?? person.email}</span>
                <Chip>{`${t(`role.${person.role}`)} · ${t(`function.${person.function}`)}`}</Chip>
                {person.operator ? <Chip tone="info">{t("dossier.operator")}</Chip> : null}
              </span>
              {person.name && person.email ? (
                <span className="text-text-secondary-dark text-sm">{person.email}</span>
              ) : null}
              <span className="text-text-muted text-sm">{personFacts(person).join(" · ")}</span>
            </span>
            <ActsMenu
              label={person.name ?? person.email ?? t("dossier.team")}
              icon={MENU_ICON}
              acts={personActs(account, person)}
              words={actsWords()}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function InvitationsCard({ account }: { account: FirmAccount }) {
  return (
    <Card>
      <CardTitle icon={<EnvelopeSimpleIcon size={22} aria-hidden />} aside={String(account.invitations.length)}>
        {t("dossier.invitations")}
      </CardTitle>
      {account.invitations.length === 0 ? (
        <EmptyState icon={<EnvelopeSimpleIcon size={32} aria-hidden />} title={t("dossier.no_invitations")} />
      ) : (
        <ul className="flex flex-col">
          {account.invitations.map((invitation) => (
            <li
              key={invitation.email}
              className="border-grey-100 flex flex-col gap-0.5 border-t py-3 first:border-t-0 first:pt-0"
            >
              <span className="text-text-primary font-semibold">{invitation.email}</span>
              <span className="text-text-muted text-sm">
                {t("dossier.invitation_line", {
                  role: t(`role.${invitation.role}`),
                  function: t(`function.${invitation.function}`),
                  day: day(invitation.expires_at),
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** A firm with no module yet, while one can be given: giving the one it contracted is the operator's next step. */
function owesModule(modules: readonly FirmModule[]): boolean {
  return !modules.some((module) => module.has) && modules.some((module) => module.state === "available");
}

/**
 * The firm's modules: "Dar o módulo" on the row of each one that can be given, in sight (the only way to do the card's
 * job is never hidden in a menu), and "Tirar o módulo" in the "⋯" of one the firm has.
 */
function ModulesCard({ firm, name, modules }: { firm: string; name: string; modules: readonly FirmModule[] | null }) {
  if (!modules) return <CardFailed title={t("dossier.modules")} what={t("dossier.modules_what")} />;
  const first = owesModule(modules);
  return (
    <Card>
      <CardTitle icon={<PuzzlePieceIcon size={22} aria-hidden />}>{t("dossier.modules")}</CardTitle>
      <ul className="flex flex-col">
        {modules.map((module) => (
          <li
            key={module.key}
            className="border-grey-100 flex flex-wrap items-center gap-3 border-t py-3 first:border-t-0 first:pt-0"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-text-primary font-semibold">{module.name}</span>
              <span className="text-text-muted text-sm">
                {module.has && module.since
                  ? t("dossier.module_since", { day: day(module.since) })
                  : t("dossier.module_not")}
              </span>
            </span>
            {module.state === "coming_soon" && !module.has ? <Chip>{t("dossier.coming_soon")}</Chip> : null}
            {!module.has && module.state === "available" ? (
              <ConfirmButton
                variant={first ? "primary" : "outline"}
                act={{
                  key: `give-${module.key}`,
                  label: t("dossier.give"),
                  title: t("dossier.give_title", { module: module.name, name }),
                  line: t("dossier.give_line"),
                  note: NOTE,
                  run: setModuleAction.bind(null, firm, module.key, true),
                }}
                words={actsWords()}
              />
            ) : null}
            {module.has ? (
              <ActsMenu
                label={module.name}
                icon={MENU_ICON}
                acts={[
                  {
                    key: `take-${module.key}`,
                    label: t("dossier.take"),
                    title: t("dossier.take_title", { module: module.name, name }),
                    line: t("dossier.take_line"),
                    note: NOTE,
                    run: setModuleAction.bind(null, firm, module.key, false),
                    outcome: {
                      title: t("dossier.take_done", { module: module.name, name }),
                      line: t("dossier.take_done_line"),
                    },
                  },
                ]}
                words={actsWords()}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

const SHORT = new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", day: "2-digit", month: "2-digit" });
const LONG = new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
const calendar = (iso: string, format = LONG) => format.format(new Date(`${iso}T12:00:00Z`));

/** The firm's AI in the month (parity IA-071; D7, D43): the cost and the calls, the share of its quota, by day. */
async function AiMonthCard({ firm }: { firm: string }) {
  const claims = await currentClaims();
  const month = claims ? await readFirmAiMonth(claims, firm).catch(() => null) : null;
  if (!month) return <CardFailed title={iaWords("console.month")} what={iaWords("console.month_what")} />;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const inReais = reais(month.cost, month.usdBrl);
  return (
    <Card>
      <CardTitle icon={<CpuIcon size={22} aria-hidden />}>{iaWords("console.month")}</CardTitle>
      {month.calls === 0 ? (
        <EmptyState icon={<CpuIcon size={32} aria-hidden />} title={iaWords("console.month_empty")} />
      ) : (
        <>
          <div className="flex flex-col gap-0.5">
            <span className="text-text-primary-dark text-3xl font-extrabold tabular-nums">{dollars(month.cost)}</span>
            {inReais ? <span className="text-text-muted text-sm">{inReais}</span> : null}
            <span className="text-text-secondary-dark text-sm">
              {[
                month.calls === 1 ? iaWords("console.calls_one") : iaWords("console.calls", { calls: month.calls }),
                month.unpriced ? iaWords("console.unpriced", { count: month.unpriced }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
          <DayBars
            label={iaWords("console.month")}
            words={{
              show: iaWords("console.table_show"),
              day: iaWords("console.table_day"),
              value: iaWords("console.table_cost"),
            }}
            bars={everyDay(month.days, month.month, today).map((d) => ({
              key: d.day,
              short: calendar(d.day, SHORT),
              day: calendar(d.day),
              value: d.cost,
              said: dollars(d.cost),
            }))}
          />
        </>
      )}
      <p className="text-text-muted text-sm">
        {month.share === null
          ? iaWords("console.month_no_quota")
          : iaWords("console.month_share", { percent: month.share })}
      </p>
    </Card>
  );
}

function ModulesSkeleton() {
  return (
    <Card aria-busy="true">
      <Skeleton className="h-6 w-32 rounded-md" />
      <Skeleton className="h-12 rounded-md" />
      <Skeleton className="h-12 rounded-md" />
    </Card>
  );
}

export default async function FirmDossier({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const claims = await currentClaims();
  if (!claims) return null;
  // The account, how the firm's OneJur runs and its modules are read together: they decide what comes first.
  const [read, operation, modules] = await Promise.all([
    readFirmAccount(claims, id).catch(() => undefined),
    readFirmOperation(claims, id).catch(() => null),
    readFirmModules(claims, id)
      .then((answer) => answer.modules)
      .catch(() => null),
  ]);
  if (read && !read.account) notFound();
  const account = read?.account;
  const wrong = operation ? operationWrong(operation).length > 0 : false;
  const modulesFirst = modules ? owesModule(modules) : false;
  return (
    <>
      <Link href="/admin/escritorios" className="text-text-secondary-dark text-sm font-semibold">
        {`← ${t("dossier.back")}`}
      </Link>
      {account ? (
        <>
          <PageHeader
            title={account.name}
            aside={
              <span className="flex flex-wrap items-center gap-3">
                <span className="text-text-muted text-sm">
                  {t("dossier.created", { day: day(account.created_at) })}
                </span>
                <Link
                  href={`/admin/auditoria?escritorio=${account.id}`}
                  className="text-primary hover:text-primary-strong text-sm font-semibold"
                >
                  {t("dossier.trail")}
                </Link>
              </span>
            }
          />
          {operation && wrong ? <OperationCard o={operation} /> : null}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="flex flex-col gap-6">
              {modulesFirst ? <ModulesCard firm={account.id} name={account.name} modules={modules} /> : null}
              <AccountCard account={account} />
              <Suspense fallback={<ModulesSkeleton />}>
                <BillingCard account={account} />
              </Suspense>
              <Suspense fallback={<ModulesSkeleton />}>
                <MoneyCard firm={account.id} />
              </Suspense>
              {modulesFirst ? null : <ModulesCard firm={account.id} name={account.name} modules={modules} />}
              <Suspense fallback={<ModulesSkeleton />}>
                <AiMonthCard firm={account.id} />
              </Suspense>
            </div>
            <div className="flex flex-col gap-6">
              <TeamCard account={account} />
              <InvitationsCard account={account} />
              <Suspense fallback={<ModulesSkeleton />}>
                <AccessCard firm={account.id} />
              </Suspense>
              {wrong ? null : operation ? (
                <OperationCard o={operation} />
              ) : (
                <CardFailed title={t("dossier.operation")} what={t("dossier.operation_what")} />
              )}
            </div>
          </div>
        </>
      ) : (
        <CardFailed title={t("dossier.account")} what={t("dossier.account_what")} />
      )}
    </>
  );
}
