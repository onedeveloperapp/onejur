// Trabalhos, what OneJur does by itself (parity OP-053, OP-042): whether the worker is alive, the jobs that died with
// the acts on them, what is late or waits to try again, the schedules, what the hourly nets corrected, the failures of
// the week and what ran in a day, the lanes, and what is kept and for how long. Never what a job carries.
import { CheckCircleIcon, WarningIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import {
  cadence,
  firmsLine,
  jobName,
  keptFor,
  lasted,
  operatorRefusals,
  operatorWords as t,
  readJobs,
  type JobOutcome,
  type JobsConsole,
  type RetentionClass,
} from "../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton, type ActsWords } from "../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import type { Tone } from "../../../../ui/tone.ts";
import { discardDeadAction, retryDeadAction } from "./actions.ts";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("jobs.title") };

const WHEN = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
const when = (at: string | Date) => WHEN.format(new Date(at));

const TONE: Record<JobOutcome, Tone> = {
  done: "success",
  retry: "warning",
  dead: "error",
  lease_expired: "warning",
  merged: "neutral",
};

const counted = (count: number) => (count === 1 ? t("jobs.count_one") : t("jobs.count", { count }));

function joined(...parts: (string | null | undefined)[]): string {
  return parts.filter(Boolean).join(" · ");
}

function Row({ title, line, aside }: { title: ReactNode; line?: string; aside?: ReactNode }) {
  return (
    <li className="border-grey-100 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-col">
        <span className="text-text-primary font-semibold">{title}</span>
        {line ? <span className="text-text-muted text-sm break-words">{line}</span> : null}
      </div>
      {aside ? <div className="flex flex-wrap items-center gap-2">{aside}</div> : null}
    </li>
  );
}

function Quiet({ children }: { children: ReactNode }) {
  return <p className="text-text-muted text-sm">{children}</p>;
}

function Beat({ jobs }: { jobs: JobsConsole }) {
  const worker = jobs.processes.find((one) => one.process === "worker");
  if (worker && !jobs.worker_late) {
    return (
      <Notice tone="success" icon={<CheckCircleIcon size={18} />}>
        {t("jobs.beat_ok", { time: when(worker.at) })}
      </Notice>
    );
  }
  return (
    <Notice tone="error" icon={<WarningIcon size={18} />}>
      {worker ? t("jobs.beat_late", { time: when(worker.at) }) : t("jobs.beat_never")}
    </Notice>
  );
}

function actWords(confirm: string): ActsWords {
  return {
    back: t("jobs.back"),
    confirm,
    save: t("jobs.save"),
    working: t("jobs.working"),
    failed: t("error.failed"),
    errors: operatorRefusals(["jobs_none", "reason_invalid"]),
  };
}

function Dead({ dead }: { dead: JobsConsole["dead"] }) {
  return (
    <Card>
      <CardTitle hint={t("jobs.dead_hint")}>{t("jobs.dead")}</CardTitle>
      {dead.length === 0 ? (
        <EmptyState
          icon={<CheckCircleIcon size={32} aria-hidden />}
          title={t("jobs.dead_none")}
          line={t("jobs.dead_none_line")}
        />
      ) : (
        <ul className="flex flex-col">
          {dead.map((one) => {
            const name = jobName(one.kind);
            const key = `${one.kind}-${one.code}`.replace(/[^a-z0-9]+/giu, "-");
            return (
              <Row
                key={key}
                title={name}
                line={joined(
                  counted(one.count),
                  one.code || t("jobs.no_code"),
                  firmsLine(one.firms),
                  one.count === 1
                    ? t("jobs.at", { time: when(one.last_at) })
                    : t("jobs.since", { time: when(one.first_at) }),
                )}
                aside={
                  <>
                    <ConfirmButton
                      act={{
                        key: `retry-${key}`,
                        label: t("jobs.retry"),
                        title: t("jobs.retry_title", { name }),
                        line: t("jobs.retry_line"),
                        confirm: t("jobs.retry"),
                        run: retryDeadAction.bind(null, one.kind, one.code),
                      }}
                      words={actWords(t("jobs.retry"))}
                    />
                    <ConfirmButton
                      variant="text"
                      act={{
                        key: `discard-${key}`,
                        label: t("jobs.discard"),
                        title: t("jobs.discard_title", { name }),
                        line: t("jobs.discard_line"),
                        confirm: t("jobs.discard"),
                        note: { label: t("jobs.discard_reason"), minLength: 3, maxLength: 600 },
                        run: discardDeadAction.bind(null, one.kind, one.code),
                      }}
                      words={actWords(t("jobs.discard"))}
                    />
                  </>
                }
              />
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function Late({ late, retrying }: Pick<JobsConsole, "late" | "retrying">) {
  return (
    <Card>
      <CardTitle>{t("jobs.late")}</CardTitle>
      {late.length + retrying.length === 0 ? (
        <Quiet>{t("jobs.late_none")}</Quiet>
      ) : (
        <ul className="flex flex-col">
          {late.map((one) => (
            <Row
              key={`${one.kind}-${one.state}`}
              title={jobName(one.kind)}
              line={joined(counted(one.count), t("jobs.since", { time: when(one.since) }))}
              aside={
                <Chip tone={one.stopped ? "neutral" : "warning"}>
                  {t(one.stopped ? "jobs.late_stopped" : `jobs.late_${one.state}`)}
                </Chip>
              }
            />
          ))}
          {retrying.map((one) => (
            <Row
              key={`${one.kind}-${one.code}-retry`}
              title={jobName(one.kind)}
              line={joined(
                counted(one.count),
                one.code || t("jobs.no_code"),
                t("jobs.late_next", { time: when(one.next_at) }),
              )}
              aside={<Chip tone="info">{t("jobs.late_retrying")}</Chip>}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

function Schedules({ schedules }: Pick<JobsConsole, "schedules">) {
  return (
    <Card>
      <CardTitle>{t("jobs.schedules")}</CardTitle>
      <ul className="flex flex-col">
        {schedules.map((one) => (
          <Row
            key={one.kind}
            title={jobName(one.kind)}
            line={joined(
              cadence(one.every),
              one.ended_at ? t("jobs.ran", { time: when(one.ended_at) }) : t("jobs.never_ran"),
              one.enabled ? t("jobs.next", { time: when(one.next_run) }) : null,
              one.outcome === "done" ? null : one.code,
            )}
            aside={
              one.enabled ? (
                one.outcome ? (
                  <Chip tone={TONE[one.outcome]}>{t(`jobs.outcome.${one.outcome}`)}</Chip>
                ) : null
              ) : (
                <Chip>{t("jobs.schedule_off")}</Chip>
              )
            }
          />
        ))}
      </ul>
    </Card>
  );
}

function netName(net: string): string {
  return net === "work_reconciled" ? t("jobs.net.work_reconciled") : t("jobs.net.attention_reconciled");
}

function Nets({ nets }: Pick<JobsConsole, "nets">) {
  return (
    <Card>
      <CardTitle hint={t("jobs.nets_hint")}>{t("jobs.nets")}</CardTitle>
      {nets.length === 0 ? (
        <Quiet>{t("jobs.nets_none")}</Quiet>
      ) : (
        <ul className="flex flex-col">
          {nets.map((one) => (
            <Row
              key={`${one.net}-${one.kind}`}
              title={jobName(one.kind)}
              line={joined(
                netName(one.net),
                one.times === 1 ? t("jobs.times_one") : t("jobs.times", { count: one.times }),
                t("jobs.at", { time: when(one.last_at) }),
              )}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

function Failures({ failures }: Pick<JobsConsole, "failures">) {
  return (
    <Card>
      <CardTitle>{t("jobs.failures")}</CardTitle>
      {failures.length === 0 ? (
        <Quiet>{t("jobs.failures_none")}</Quiet>
      ) : (
        <ul className="flex flex-col">
          {failures.map((one) => (
            <Row
              key={one.id}
              title={jobName(one.kind)}
              line={joined(when(one.at), one.firm, t("jobs.attempt", { count: one.attempt }), one.code)}
              aside={<Chip tone={TONE[one.outcome]}>{t(`jobs.outcome.${one.outcome}`)}</Chip>}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

function Day({ day }: Pick<JobsConsole, "day">) {
  return (
    <Card>
      <CardTitle>{t("jobs.day")}</CardTitle>
      {day.length === 0 ? (
        <Quiet>{t("jobs.day_none")}</Quiet>
      ) : (
        <ul className="grid gap-x-8 sm:grid-cols-2">
          {day.map((one) => (
            <li key={one.kind} className="border-grey-100 flex flex-col border-b py-2 text-sm">
              <span className="text-text-primary font-semibold">{jobName(one.kind)}</span>
              <span className="text-text-muted">
                {joined(
                  one.done === 1 ? t("jobs.times_one") : t("jobs.times", { count: one.done }),
                  one.failed === 0
                    ? null
                    : one.failed === 1
                      ? t("jobs.failed_one")
                      : t("jobs.failed", { count: one.failed }),
                  lasted(one.ms),
                  t("jobs.last", { time: when(one.last_at) }),
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Lanes({ lanes }: Pick<JobsConsole, "lanes">) {
  return (
    <Card>
      <CardTitle hint={t("jobs.lanes_hint")}>{t("jobs.lanes")}</CardTitle>
      <ul className="grid gap-x-8 sm:grid-cols-2">
        {lanes.map((one) => (
          <li key={one.lane} className="border-grey-100 flex items-center justify-between gap-3 border-b py-2 text-sm">
            <span className="text-text-primary font-semibold">{one.lane}</span>
            <span className="text-text-muted">
              {one.enabled
                ? t("jobs.lane_line", { running: one.running, concurrency: one.concurrency, due: one.due })
                : t("jobs.lane_off")}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Kept({ retention }: { retention: readonly RetentionClass[] }) {
  return (
    <Card>
      <CardTitle hint={t("keep.hint")}>{t("keep.title")}</CardTitle>
      <ul className="flex flex-col">
        {retention.map((one) => (
          <li key={one.class} className="border-grey-100 flex flex-col gap-1 border-t py-3 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-text-primary font-semibold">{one.name}</span>
              <Chip tone={one.months || one.days ? "info" : "neutral"}>{keptFor(one)}</Chip>
            </div>
            <p className="text-text-secondary-dark text-sm">{one.basis}</p>
            {one.months || one.days ? (
              <p className="text-text-muted text-sm">
                {joined(
                  one.last_at ? t("keep.last", { time: when(one.last_at) }) : t("keep.never"),
                  one.erased === 0
                    ? one.last_at
                      ? t("keep.erased_none")
                      : null
                    : one.erased === 1
                      ? t("keep.erased_one")
                      : t("keep.erased", { count: one.erased }),
                )}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default async function JobsPage() {
  const claims = await currentClaims();
  const read = claims ? await readJobs(claims).catch(() => null) : null;
  const header = <PageHeader title={t("jobs.title")} hint={t("jobs.hint")} />;
  if (!read) {
    return (
      <>
        {header}
        <CardFailed title={t("jobs.title")} what={t("jobs.what")} />
      </>
    );
  }
  const { jobs, retention } = read;
  return (
    <>
      {header}
      <Beat jobs={jobs} />
      <Dead dead={jobs.dead} />
      <Late late={jobs.late} retrying={jobs.retrying} />
      <Schedules schedules={jobs.schedules} />
      <Nets nets={jobs.nets} />
      <Failures failures={jobs.failures} />
      <Day day={jobs.day} />
      <Lanes lanes={jobs.lanes} />
      <Kept retention={retention} />
    </>
  );
}
