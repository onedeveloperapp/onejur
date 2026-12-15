// Cópias, the copies outside the vendor in the operator's console (parity OP-033, OP-034, OP-A12; operador-plataforma
// 1.I; docs/PLANO.md 4.8): whether the copies' process is up, the last 30 dumps of the database with their size and
// state, "Fazer uma cópia agora" (through the queue) and the link of a kept dump for an hour, the last 30 copies of the
// firms' files, and the monthly drills with their report, which always says what a restore by such a copy costs.
// Sizes, codes and counts; never a person's data. For the operator at aal2 alone (the console's frame and admin).
import {
  ArrowCounterClockwiseIcon,
  CheckCircleIcon,
  DatabaseIcon,
  FilesIcon,
  ShieldCheckIcon,
  WarningIcon,
} from "@phosphor-icons/react/ssr";
import { LOCALE } from "@onejur/content";
import type { ReactNode } from "react";
import {
  copiasWords as t,
  drillLines,
  processUp,
  readBackups,
  reportWords,
  sizeOf,
  type BackupsConsole,
  type DrillState,
  type RunState,
} from "../../../../domains/copias/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import type { Tone } from "../../../../ui/tone.ts";
import { copyNowAction, dumpLinkAction } from "./actions.ts";
import { CopyNow, DumpLink } from "./copias-acts.tsx";

export const metadata = { title: t("page.title") };

const WHEN = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const when = (at: string) => WHEN.format(new Date(at));

const RUN_TONE: Record<RunState, Tone> = { running: "warning", done: "success", failed: "error" };
const DRILL_TONE: Record<DrillState, Tone> = { running: "warning", passed: "success", failed: "error" };
const RUN_WORD: Record<RunState, "state.running" | "state.done" | "state.failed"> = {
  running: "state.running",
  done: "state.done",
  failed: "state.failed",
};
const DRILL_WORD: Record<DrillState, "state.running" | "state.passed" | "state.failed"> = {
  running: "state.running",
  passed: "state.passed",
  failed: "state.failed",
};

const joined = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");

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

function Process({ copias }: { copias: BackupsConsole }) {
  const dump = copias.schedules.find((s) => s.kind === "ops.dump");
  if (!copias.process_at)
    return (
      <Notice tone="warning" icon={<WarningIcon size={18} />}>
        {t("process.never")}
      </Notice>
    );
  if (!processUp(copias.process_at))
    return (
      <Notice tone="error" icon={<WarningIcon size={18} />}>
        {t("process.late", { time: when(copias.process_at) })}
      </Notice>
    );
  return (
    <Notice tone="success" icon={<CheckCircleIcon size={18} />}>
      {joined(
        t("process.ok", { time: when(copias.process_at) }),
        dump?.enabled ? t("process.next", { time: when(dump.next_run) }) : null,
      )}
    </Notice>
  );
}

function Dumps({ copias }: { copias: BackupsConsole }) {
  const queued = copias.queued.find((q) => q.kind === "ops.dump");
  return (
    <Card>
      <CardTitle icon={<DatabaseIcon size={22} aria-hidden />} hint={t("dumps.hint")}>
        {t("dumps.title")}
      </CardTitle>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-text-secondary-dark text-sm">{t("dumps.kept", { nights: copias.keep_nights })}</p>
        <CopyNow
          run={copyNowAction}
          words={{ label: t("dumps.now"), working: t("dumps.now_working"), failed: t("error.failed") }}
        />
      </div>
      {queued ? (
        <p className="text-text-muted text-sm">
          {t(queued.state === "running" ? "dumps.running" : "dumps.queued", { time: when(queued.since) })}
        </p>
      ) : null}
      {copias.dumps.length === 0 ? (
        <EmptyState icon={<DatabaseIcon size={32} aria-hidden />} title={t("dumps.none")} line={t("dumps.none_line")} />
      ) : (
        <ul className="flex flex-col">
          {copias.dumps.map((run) => (
            <Row
              key={run.id}
              title={when(run.started_at)}
              line={joined(
                sizeOf(run.bytes),
                run.tables !== null && t("dumps.tables", { count: run.tables }),
                run.asked && t("dumps.asked"),
                run.state === "failed" && run.code,
                run.removed_at && t("dumps.removed", { time: when(run.removed_at) }),
              )}
              aside={
                <>
                  <Chip tone={RUN_TONE[run.state]}>{t(RUN_WORD[run.state])}</Chip>
                  {run.state === "done" && !run.removed_at ? (
                    <DumpLink
                      run={dumpLinkAction.bind(null, run.id)}
                      words={{
                        label: t("dumps.link"),
                        working: t("dumps.link_working"),
                        ready: t("dumps.link_ready"),
                        failed: t("error.failed"),
                      }}
                    />
                  ) : null}
                </>
              }
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

function Files({ copias }: { copias: BackupsConsole }) {
  return (
    <Card>
      <CardTitle icon={<FilesIcon size={22} aria-hidden />} hint={t("files.hint")}>
        {t("files.title")}
      </CardTitle>
      {copias.kept_files > 0 ? (
        <p className="text-text-secondary-dark text-sm">
          {copias.kept_files === 1 ? t("files.kept_one") : t("files.kept", { count: copias.kept_files })}
        </p>
      ) : null}
      {copias.erasures_waiting > 0 ? (
        <p className="text-text-muted text-sm">
          {copias.erasures_waiting === 1
            ? t("erasures.waiting_one")
            : t("erasures.waiting", { count: copias.erasures_waiting })}
        </p>
      ) : null}
      {copias.files.length === 0 ? (
        <EmptyState icon={<FilesIcon size={32} aria-hidden />} title={t("files.none")} line={t("files.none_line")} />
      ) : (
        <ul className="flex flex-col">
          {copias.files.map((run) => (
            <Row
              key={run.id}
              title={when(run.started_at)}
              line={joined(
                t("files.counts", { copied: run.counts?.copied ?? 0, removed: run.counts?.removed ?? 0 }),
                (run.counts?.missing ?? 0) > 0 && t("files.missing", { count: run.counts?.missing ?? 0 }),
                sizeOf(run.bytes),
                run.counts?.more && t("files.more"),
                run.state === "failed" && run.code,
              )}
              aside={<Chip tone={RUN_TONE[run.state]}>{t(RUN_WORD[run.state])}</Chip>}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

function Drills({ copias }: { copias: BackupsConsole }) {
  return (
    <Card>
      <CardTitle icon={<ArrowCounterClockwiseIcon size={22} aria-hidden />} hint={t("drills.hint")}>
        {t("drills.title")}
      </CardTitle>
      <Notice tone="info" icon={<ShieldCheckIcon size={18} />}>
        {t("drills.consequence")}
      </Notice>
      {copias.drills.length === 0 ? (
        <EmptyState
          icon={<ArrowCounterClockwiseIcon size={32} aria-hidden />}
          title={t("drills.none")}
          line={t("drills.none_line")}
        />
      ) : (
        <ul className="flex flex-col">
          {copias.drills.map((drill) => (
            <li
              key={drill.id}
              className="border-grey-100 flex flex-col gap-1.5 border-t py-3 first:border-t-0 first:pt-0 last:pb-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-text-primary font-semibold">{when(drill.started_at)}</span>
                <Chip tone={DRILL_TONE[drill.state]}>{t(DRILL_WORD[drill.state])}</Chip>
              </div>
              {drill.state !== "running" ? (
                <p className="text-text-secondary-dark text-sm">{reportWords(drill.report)}</p>
              ) : null}
              <ul className="text-text-muted flex flex-col gap-0.5 text-sm">
                {drillLines(drill, when).map((line) => (
                  <li key={line} className="break-words">
                    {line}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default async function CopiasPage() {
  const claims = await currentClaims();
  const read = claims ? await readBackups(claims).catch(() => null) : null;
  const header = <PageHeader title={t("page.title")} hint={t("page.hint")} />;
  if (!read) {
    return (
      <>
        {header}
        <CardFailed title={t("page.title")} what={t("page.what")} />
      </>
    );
  }
  const { copias } = read;
  return (
    <>
      {header}
      <Process copias={copias} />
      <Dumps copias={copias} />
      <Files copias={copias} />
      <Drills copias={copias} />
    </>
  );
}
