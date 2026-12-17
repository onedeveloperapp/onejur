// IA, the operator's console of AI (parity IA-008, IA-016, IA-017, IA-020, IA-071 to IA-073; D43: counts and cost,
// never what a firm keeps): what the AI cost over the last 30 days, by day, by firm (each opening its dossier), by
// task and by model, the calls with no price apart; each provider's health and whether production holds its key; each
// task with its ceiling, the act to change it, its texts in force and the measure of what a person decided of its
// answers over 90 days; the decisions with their hold and the act to hold or release one in every firm; the prices of
// each model and the exchange rate, each with its form; and the executor's check in a firm the operator chooses, run
// by the queue, with the last ones (IA-011). Each task opens its page, with its texts and the form of a new one. A
// provider out of the air is said first, above every card: the firms' AI work waits on it (parity IA-A, v1's lesson of
// a revoked key nobody saw for two weeks).
import {
  CheckCircleIcon,
  CpuIcon,
  CurrencyDollarIcon,
  DotsThreeIcon,
  GaugeIcon,
  HandIcon,
  ListChecksIcon,
  PlugsIcon,
  StackIcon,
  TagIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  approvedAsCame,
  dollars,
  everyDay,
  iaHas,
  iaRefusals,
  iaWords as t,
  reais,
  readAiConsole,
  type Accuracy,
  type AiConsole,
  type AiSpend,
  type ConsoleTask,
  type ExecutorCheck,
  type IaKey,
} from "../../../../domains/ia/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ActsMenu, ConfirmButton, type ActsWords } from "../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { DayBars } from "../../../../ui/day-bars.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import type { Tone } from "../../../../ui/tone.ts";
import { RetryButton } from "../../../../ui/retry-button.tsx";
import { ceilingAction, checkAction, holdAction } from "./actions.ts";
import { PriceForm, RateForm, type ConsoleFormWords } from "./console-forms.tsx";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("console.title") };

const DAYS = 30;
const MENU_ICON = <DotsThreeIcon size={22} weight="bold" aria-hidden />;
const NOTE = { label: t("console.note"), hint: t("console.note_hint"), minLength: 8, maxLength: 500 };
const CODES = [
  "not_operator",
  "note_invalid",
  "ceiling_invalid",
  "task_unknown",
  "decision_unknown",
  "rate_invalid",
  "price_invalid",
  "source_invalid",
  "model_invalid",
  "firm_not_found",
  "check_waiting",
];
const SAMPLES = [10, 25, 50];
const CEILING_TONE: Record<ConsoleTask["ceiling"], Tone> = {
  autonomous: "success",
  sampled: "info",
  approval: "primary",
};

const DAY = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const SHORT = new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", day: "2-digit", month: "2-digit" });
const LONG = new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
const TIME = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const COUNT = new Intl.NumberFormat(LOCALE);
const PRICE = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "USD", maximumFractionDigits: 4 });
const RATE = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "BRL", maximumFractionDigits: 4 });

/** A moment, as a day in Brasília. */
const day = (at: string) => DAY.format(new Date(at));
/** A calendar day ("2026-12-10"), whatever the time zone. */
const calendar = (iso: string, format = LONG) => format.format(new Date(`${iso}T12:00:00Z`));

function actsWords(): ActsWords {
  return {
    back: t("console.back"),
    confirm: t("console.confirm"),
    save: t("console.confirm"),
    working: t("console.working"),
    failed: t("error.failed"),
    errors: iaRefusals(CODES),
  };
}

function formWords(): ConsoleFormWords {
  return {
    note: t("console.note"),
    noteHint: t("console.note_hint"),
    save: t("console.f_save"),
    saving: t("console.working"),
    saved: t("console.f_saved"),
    unchanged: t("console.f_unchanged"),
    failed: t("error.failed"),
    errors: iaRefusals(CODES),
    fields: {
      model: t("console.f_model"),
      modelHint: t("console.f_model_hint"),
      in: t("console.f_in"),
      out: t("console.f_out"),
      cacheRead: t("console.f_read"),
      cacheWrite: t("console.f_write"),
      cacheHint: t("console.f_cache_hint"),
      source: t("console.f_source"),
      sourceHint: t("console.f_source_hint"),
      rate: t("console.f_rate"),
      rateHint: t("console.f_rate_hint"),
    },
  };
}

/** A cost in dollars, and in reais beside it when the operator wrote the exchange rate. */
function Cost({ micros, rate }: { micros: number; rate: number | null }) {
  const inReais = reais(micros, rate);
  return (
    <span className="flex flex-col items-end">
      <span className="text-text-primary font-semibold tabular-nums">{dollars(micros)}</span>
      {inReais ? <span className="text-text-muted text-xs tabular-nums">{inReais}</span> : null}
    </span>
  );
}

function callsLine(calls: number, unpriced: number): string {
  const said = calls === 1 ? t("console.calls_one") : t("console.calls", { calls: COUNT.format(calls) });
  return unpriced ? `${said} · ${t("console.unpriced", { count: COUNT.format(unpriced) })}` : said;
}

function CostCard({ spend }: { spend: AiSpend }) {
  const total = spend.days.reduce((sum, d) => sum + d.cost, 0);
  const calls = spend.days.reduce((sum, d) => sum + d.calls, 0);
  const unpriced = spend.days.reduce((sum, d) => sum + d.unpriced, 0);
  const inReais = reais(total, spend.usdBrl);
  return (
    <Card className="lg:col-span-2">
      <CardTitle icon={<CurrencyDollarIcon size={22} aria-hidden />}>{t("console.cost", { days: DAYS })}</CardTitle>
      {calls === 0 ? (
        <EmptyState
          icon={<CurrencyDollarIcon size={32} aria-hidden />}
          title={t("console.cost_empty")}
          line={t("console.cost_empty_line")}
        />
      ) : (
        <>
          <div className="flex flex-col gap-0.5">
            <span className="text-text-primary-dark text-4xl font-extrabold tabular-nums">{dollars(total)}</span>
            <span className="text-text-muted text-sm">
              {inReais
                ? t("console.in_reais", { value: inReais, rate: RATE.format(spend.usdBrl ?? 0) })
                : t("console.no_rate")}
            </span>
            <span className="text-text-secondary-dark text-sm">{callsLine(calls, unpriced)}</span>
          </div>
          <DayBars
            label={t("console.cost", { days: DAYS })}
            words={{ show: t("console.table_show"), day: t("console.table_day"), value: t("console.table_cost") }}
            bars={everyDay(spend.days, spend.from, spend.to).map((d) => ({
              key: d.day,
              short: calendar(d.day, SHORT),
              day: calendar(d.day),
              value: d.cost,
              said: d.calls ? `${dollars(d.cost)} · ${callsLine(d.calls, d.unpriced)}` : dollars(0),
            }))}
          />
        </>
      )}
    </Card>
  );
}

const CHECK_TONE: Record<ExecutorCheck["status"], Tone> = { waiting: "info", done: "success", failed: "error" };

function checkLine(check: ExecutorCheck): string | null {
  if (check.status === "failed") return check.code ? t("console.check_code", { code: check.code }) : null;
  if (check.status !== "done" || !check.model) return null;
  return t("console.check_result", {
    model: check.model,
    cost: check.priced === false ? t("console.check_unpriced") : dollars(check.cost ?? 0),
    seconds: ((check.ms ?? 0) / 1000).toLocaleString(LOCALE, { maximumFractionDigits: 1 }),
  });
}

function ChecksCard({ console: read }: { console: AiConsole }) {
  const first = read.firms[0];
  return (
    <Card>
      <CardTitle icon={<CheckCircleIcon size={22} aria-hidden />} hint={t("console.checks_hint")}>
        {t("console.checks")}
      </CardTitle>
      {read.checks.length ? (
        <ul className="flex flex-col">
          {read.checks.map((check) => {
            const line = checkLine(check);
            return (
              <li
                key={check.id}
                className="border-grey-100 flex flex-col gap-1 border-t py-2.5 first:border-t-0 first:pt-0"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-text-primary text-sm font-semibold">{check.firm}</span>
                  <Chip tone={CHECK_TONE[check.status]}>{t(`console.check_${check.status}`)}</Chip>
                </div>
                {line ? <span className="text-text-secondary-dark text-sm">{line}</span> : null}
                <span className="text-text-muted text-xs">
                  {t("console.check_when", {
                    day: day(check.requestedAt),
                    time: TIME.format(new Date(check.requestedAt)),
                  })}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState icon={<CheckCircleIcon size={32} aria-hidden />} title={t("console.checks_empty")} />
      )}
      <div className="flex flex-wrap gap-2">
        {first ? (
          <ConfirmButton
            act={{
              key: "check",
              label: t("console.check_run"),
              title: t("console.check_title"),
              line: t("console.check_line"),
              choose: {
                label: t("console.check_choose"),
                value: first.id,
                options: read.firms.map((firm) => ({
                  value: firm.id,
                  label: firm.test ? t("console.check_test", { name: firm.name }) : firm.name,
                })),
              },
              run: checkAction,
            }}
            words={actsWords()}
          />
        ) : null}
        {read.checks.some((check) => check.status === "waiting") ? (
          <RetryButton label={t("console.reread")} busyLabel={t("console.rereading")} />
        ) : null}
      </div>
    </Card>
  );
}

function ProvidersCard({ console: read }: { console: AiConsole }) {
  return (
    <Card id="provedores" className="scroll-mt-6">
      <CardTitle icon={<PlugsIcon size={22} aria-hidden />}>{t("console.providers")}</CardTitle>
      <ul className="flex flex-col">
        {read.providers.map((p) => (
          <li
            key={p.provider}
            className="border-grey-100 flex flex-col gap-1.5 border-t py-3 first:border-t-0 first:pt-0"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-text-primary font-bold capitalize">{p.provider}</span>
              <Chip tone={p.downSince ? "error" : "success"}>
                {p.downSince ? t("console.provider_down", { day: day(p.downSince) }) : t("console.provider_up")}
              </Chip>
            </div>
            <Chip tone={p.hasKey === false ? "warning" : "neutral"} className="self-start">
              {p.hasKey === null ? t("console.key_unknown") : p.hasKey ? t("console.key_yes") : t("console.key_no")}
            </Chip>
            <p className="text-text-muted text-sm">
              {[
                p.inForce === 1
                  ? t("console.provider_versions_one")
                  : t("console.provider_versions", { count: p.inForce }),
                p.checkedAt
                  ? t("console.provider_checked", { day: day(p.checkedAt), time: TIME.format(new Date(p.checkedAt)) })
                  : t("console.provider_never"),
                p.lastCode ? t("console.provider_code", { code: p.lastCode }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** A list of totals with a thin bar each, the dearest first: one hue, the bar's length the share of the dearest. */
function Totals({
  rows,
  rate,
}: {
  rows: { key: string; name: ReactNode; cost: number; line: string }[];
  rate: number | null;
}) {
  if (!rows.length) return <EmptyState icon={<StackIcon size={32} aria-hidden />} title={t("console.by_empty")} />;
  const max = Math.max(...rows.map((r) => r.cost), 0);
  return (
    <ul className="flex flex-col">
      {rows.map((row) => (
        <li key={row.key} className="border-grey-100 flex flex-col gap-1.5 border-t py-2.5 first:border-t-0 first:pt-0">
          <div className="flex items-start justify-between gap-3">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-text-primary text-sm font-semibold break-words">{row.name}</span>
              <span className="text-text-muted text-xs">{row.line}</span>
            </span>
            <Cost micros={row.cost} rate={rate} />
          </div>
          <span aria-hidden className="bg-grey-50 h-1.5 overflow-hidden rounded-full">
            <span
              className="bg-primary block h-full rounded-full"
              style={{ width: max > 0 ? `${Math.max(1, (row.cost * 100) / max)}%` : "0" }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

function SpendCards({ spend }: { spend: AiSpend }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardTitle icon={<StackIcon size={22} aria-hidden />}>{t("console.by_firm")}</CardTitle>
        {spend.firms.length ? (
          <Totals
            rate={spend.usdBrl}
            rows={spend.firms.map((f) => ({
              key: f.id,
              name: (
                <Link href={`/admin/escritorios/${f.id}`} className="text-text-primary hover:text-primary-strong">
                  {f.name}
                </Link>
              ),
              cost: f.cost,
              line: callsLine(f.calls, f.unpriced),
            }))}
          />
        ) : (
          <EmptyState icon={<StackIcon size={32} aria-hidden />} title={t("console.by_firm_empty")} />
        )}
      </Card>
      <div className="flex flex-col gap-6">
        <Card>
          <CardTitle icon={<ListChecksIcon size={22} aria-hidden />}>{t("console.by_task")}</CardTitle>
          <Totals
            rate={spend.usdBrl}
            rows={spend.tasks.map((task) => ({
              key: task.task,
              name: task.name,
              cost: task.cost,
              line: callsLine(task.calls, task.unpriced),
            }))}
          />
        </Card>
        <Card>
          <CardTitle icon={<CpuIcon size={22} aria-hidden />}>{t("console.by_model")}</CardTitle>
          <Totals
            rate={spend.usdBrl}
            rows={spend.models.map((m) => ({
              key: m.model,
              name: m.model,
              cost: m.cost,
              line: `${callsLine(m.calls, m.unpriced)} · ${t("console.tokens", {
                in: COUNT.format(m.tokensIn),
                out: COUNT.format(m.tokensOut),
              })}`,
            }))}
          />
        </Card>
      </div>
    </div>
  );
}

/** The platform's AI account out of the air, first on the page: every firm's AI work waits on it. */
function DownNotice({ console: read }: { console: AiConsole }) {
  const down = read.providers.filter((p) => p.downSince);
  if (down.length === 0) return null;
  return (
    <Notice tone="error" icon={<WarningCircleIcon size={20} aria-hidden />}>
      <span className="flex flex-col gap-1">
        {down.map((p) => {
          const at = new Date(p.downSince!);
          return (
            <span key={p.provider}>
              {t("console.down_notice", { provider: p.provider, day: day(p.downSince!), time: TIME.format(at) })}
              {p.hasKey === false ? ` ${t("console.down_no_key")}` : null}
            </span>
          );
        })}
        <a href="#provedores" className="text-primary hover:text-primary-strong w-fit text-sm font-semibold">
          {t("console.down_go")}
        </a>
      </span>
    </Notice>
  );
}

function ceilingWord(task: Pick<ConsoleTask, "ceiling" | "ceilingPercent">): string {
  if (task.ceiling === "sampled") return t("console.ceiling_sampled", { percent: task.ceilingPercent ?? 0 });
  return task.ceiling === "approval" ? t("console.ceiling_approval") : t("console.ceiling_autonomous");
}

function areaWord(area: string): string {
  const key = `console.area.${area}`;
  return iaHas(key) ? t(key as IaKey) : area;
}

function TaskRow({ task, measure }: { task: ConsoleTask; measure: Accuracy | undefined }) {
  const share = measure ? approvedAsCame(measure) : null;
  const decided = measure ? measure.approved + measure.edited + measure.rejected + measure.returned : 0;
  const now = task.ceiling === "sampled" ? `sampled:${task.ceilingPercent ?? 0}` : task.ceiling;
  const samples = [...new Set([...SAMPLES, ...(task.ceilingPercent ? [task.ceilingPercent] : [])])].sort(
    (a, b) => a - b,
  );
  return (
    <li className="border-grey-100 flex items-start justify-between gap-3 border-t py-3 first:border-t-0">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/admin/ia/tarefas/${task.key}`}
            className="text-text-primary hover:text-primary-strong text-sm font-bold"
          >
            {task.name}
          </Link>
          <Chip tone={CEILING_TONE[task.ceiling]}>{ceilingWord(task)}</Chip>
          {task.shadow ? <Chip>{t("console.shadow")}</Chip> : null}
          {task.active ? null : <Chip>{t("console.inactive")}</Chip>}
        </div>
        <span className="text-text-muted font-mono text-xs break-words">{task.key}</span>
        <span className="text-text-secondary-dark text-sm">
          {[
            task.general
              ? t("console.general", { version: task.general.version, model: task.general.model })
              : t("console.general_none"),
            ...task.modules.map((m) => t("console.module_text", { module: m.module, version: m.version })),
          ].join(" · ")}
        </span>
        <span className="text-text-muted text-xs">
          {share === null
            ? t("console.measure_none")
            : decided === 1
              ? t("console.measure_one", { percent: share })
              : t("console.measure", { percent: share, count: COUNT.format(decided) })}
        </span>
      </div>
      <ActsMenu
        label={t("console.acts", { name: task.name })}
        icon={MENU_ICON}
        acts={[
          {
            key: `ceiling-${task.key}`,
            label: t("console.change_ceiling"),
            title: t("console.ceiling_title", { task: task.name }),
            line: t("console.ceiling_line"),
            choose: {
              label: t("console.ceiling_choose"),
              value: now,
              options: [
                { value: "autonomous", label: t("console.ceiling_autonomous") },
                ...samples.map((percent) => ({
                  value: `sampled:${percent}`,
                  label: t("console.ceiling_sampled", { percent }),
                })),
                { value: "approval", label: t("console.ceiling_approval") },
              ],
            },
            note: NOTE,
            run: ceilingAction.bind(null, task.key),
          },
        ]}
        words={actsWords()}
      />
    </li>
  );
}

function TasksCard({ console: read }: { console: AiConsole }) {
  const measures = new Map(read.accuracy.map((a) => [a.task, a]));
  const areas = new Map<string, ConsoleTask[]>();
  for (const task of read.tasks) {
    const area = task.key.split(".")[0] ?? task.key;
    areas.set(area, [...(areas.get(area) ?? []), task]);
  }
  return (
    <Card>
      <CardTitle icon={<GaugeIcon size={22} aria-hidden />} hint={t("console.tasks_hint")}>
        {t("console.tasks")}
      </CardTitle>
      <div className="flex flex-col">
        {[...areas.entries()].map(([area, tasks]) => (
          <details key={area} className="border-grey-100 border-t py-2 first:border-t-0">
            <summary className="text-text-primary flex cursor-pointer flex-wrap items-center gap-2 py-1 font-semibold">
              {areaWord(area)}
              <span className="text-text-muted text-sm font-normal">
                {tasks.length === 1 ? t("console.tasks_count_one") : t("console.tasks_count", { count: tasks.length })}
              </span>
              {tasks.some((task) => task.ceiling !== "autonomous") ? (
                <Chip tone="info">
                  {tasks
                    .filter((task) => task.ceiling !== "autonomous")
                    .map((task) => ceilingWord(task))
                    .filter((word, index, all) => all.indexOf(word) === index)
                    .join(" · ")}
                </Chip>
              ) : null}
            </summary>
            <ul className="flex flex-col pl-1">
              {tasks.map((task) => (
                <TaskRow key={task.key} task={task} measure={measures.get(task.key)} />
              ))}
            </ul>
          </details>
        ))}
      </div>
    </Card>
  );
}

function decisionTitle(key: string): string {
  const title = `decision.${key}.title`;
  return iaHas(title) ? t(title) : key;
}

function DecisionsCard({ console: read }: { console: AiConsole }) {
  return (
    <Card>
      <CardTitle icon={<HandIcon size={22} aria-hidden />} hint={t("console.decisions_hint")}>
        {t("console.decisions")}
      </CardTitle>
      <ul className="flex flex-col">
        {read.decisions.map((d) => {
          const title = decisionTitle(d.key);
          return (
            <li
              key={d.key}
              className="border-grey-100 flex items-start justify-between gap-3 border-t py-3 first:border-t-0 first:pt-0"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-text-primary text-sm font-bold">{title}</span>
                  {d.held ? <Chip tone="warning">{t("console.held")}</Chip> : null}
                </div>
                <span className="text-text-muted text-xs">
                  {d.held && d.heldAt
                    ? t("console.held_since", { day: day(d.heldAt), note: d.heldNote ?? "" })
                    : t("console.free")}
                </span>
              </div>
              <ActsMenu
                label={t("console.acts", { name: title })}
                icon={MENU_ICON}
                acts={[
                  d.held
                    ? {
                        key: `release-${d.key}`,
                        label: t("console.release"),
                        title: t("console.release_title", { decision: title }),
                        line: t("console.release_line"),
                        note: NOTE,
                        run: holdAction.bind(null, d.key, false),
                      }
                    : {
                        key: `hold-${d.key}`,
                        label: t("console.hold"),
                        title: t("console.hold_title", { decision: title }),
                        line: t("console.hold_line"),
                        note: NOTE,
                        run: holdAction.bind(null, d.key, true),
                      },
                ]}
                words={actsWords()}
              />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

const price = (value: number | null) => (value === null ? t("console.price_rule") : PRICE.format(value));

function PricesCard({ console: read }: { console: AiConsole }) {
  const words = formWords();
  return (
    <Card>
      <CardTitle icon={<TagIcon size={22} aria-hidden />} hint={t("console.prices_hint")}>
        {t("console.prices")}
      </CardTitle>
      <ul className="flex flex-col">
        {read.prices.map((p) => (
          <li key={p.model} className="border-grey-100 flex flex-col gap-1 border-t py-3 first:border-t-0 first:pt-0">
            <span className="text-text-primary text-sm font-bold">{p.model}</span>
            <span className="text-text-secondary-dark text-sm">
              {t("console.price_line", {
                in: PRICE.format(p.in),
                out: PRICE.format(p.out),
                read: price(p.cacheRead),
                write: price(p.cacheWrite),
              })}
            </span>
            {p.longContext ? (
              <span className="text-text-secondary-dark text-sm">
                {t("console.price_long", {
                  tokens: COUNT.format(p.longContext.aboveTokensIn),
                  in: PRICE.format(p.longContext.in),
                  out: PRICE.format(p.longContext.out),
                })}
              </span>
            ) : null}
            {p.changes.map((c) => (
              <span key={c.from} className="text-text-secondary-dark text-sm">
                {t("console.price_change", { day: calendar(c.from), in: price(c.in), out: price(c.out) })}
              </span>
            ))}
            <span className="text-text-muted flex flex-wrap gap-x-2 text-xs">
              {p.checkedOn ? <span>{t("console.price_checked", { day: calendar(p.checkedOn) })}</span> : null}
              {p.source ? (
                <a href={p.source} target="_blank" rel="noreferrer" className="text-primary-strong font-semibold">
                  {t("console.price_source")}
                </a>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      <details className="border-grey-100 border-t pt-3">
        <summary className="text-primary-strong w-fit cursor-pointer text-sm font-semibold">
          {t("console.price_form")}
        </summary>
        <div className="pt-3">
          <PriceForm models={read.prices.map((p) => p.model)} words={words} />
        </div>
      </details>
    </Card>
  );
}

function RateCard({ console: read }: { console: AiConsole }) {
  const words = { ...formWords(), save: t("console.f_rate_save"), saved: t("console.f_rate_saved") };
  return (
    <Card>
      <CardTitle icon={<CurrencyDollarIcon size={22} aria-hidden />}>{t("console.rate")}</CardTitle>
      <p className="text-text-primary text-sm font-semibold">
        {read.usdBrl ? t("console.rate_now", { rate: RATE.format(read.usdBrl) }) : t("console.rate_none")}
      </p>
      <details>
        <summary className="text-primary-strong w-fit cursor-pointer text-sm font-semibold">
          {t("console.rate_form")}
        </summary>
        <div className="pt-3">
          <RateForm rate={read.usdBrl ? String(read.usdBrl).replace(".", ",") : ""} words={words} />
        </div>
      </details>
    </Card>
  );
}

export default async function AiConsolePage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readAiConsole(claims, DAYS).catch(() => null);
  const header = <PageHeader title={t("console.title")} hint={t("console.hint")} />;
  if (!read) {
    return (
      <>
        {header}
        <CardFailed title={t("console.title")} what={t("console.what")} />
      </>
    );
  }
  return (
    <>
      {header}
      <DownNotice console={read.console} />
      <div className="grid gap-6 lg:grid-cols-3">
        <CostCard spend={read.spend} />
        <div className="flex flex-col gap-6">
          <ProvidersCard console={read.console} />
          <ChecksCard console={read.console} />
        </div>
      </div>
      <SpendCards spend={read.spend} />
      <TasksCard console={read.console} />
      <div className="grid gap-6 lg:grid-cols-2">
        <DecisionsCard console={read.console} />
        <div className="flex flex-col gap-6">
          <PricesCard console={read.console} />
          <RateCard console={read.console} />
        </div>
      </div>
    </>
  );
}
