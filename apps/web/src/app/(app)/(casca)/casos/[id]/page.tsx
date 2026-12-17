// A case (parity CA-016, CA-021, CA-027, CA-009; docs/PLANO.md F3: the top in one transaction). Its head says the
// case's number, who it is for, its area and stage, who answers for it; the top says with whom the case is, since when
// and what waits for whom, each line named by the rule of the case (caso-v1) and placed where it is solved; then the
// path of the case, the people it is for and its summary. The page follows the firm's cases on its own.
import {
  ArrowLeftIcon,
  ClipboardTextIcon,
  ClockCounterClockwiseIcon,
  CompassIcon,
  HourglassIcon,
  LinkSimpleIcon,
  UsersIcon,
} from "@phosphor-icons/react/ssr";
import type { CaseLine, CaseStep } from "@onejur/rules/caso";
import { CASE_STEPS } from "@onejur/rules/caso";
import { formatCnj } from "@onejur/rules/cnj";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  casesCpf as cpf,
  casesDay as day,
  casesHas,
  casesRefusals,
  casesWords as t,
  readCaseDocuments,
  readCasePapers,
  readCaseTimeline,
  readCaseTop,
  type CaseEvent,
  type CaseTop,
} from "../../../../../domains/casos/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { StateLine } from "../../../../../ui/state-line.tsx";
import { AccountCard } from "./account-card.tsx";
import { DocumentsCard } from "./documents-card.tsx";
import { PapersCard } from "./papers-card.tsx";
import { LinkCard } from "./link-card.tsx";
import { CourtCard } from "./court-card.tsx";
import { LawsuitsCard } from "./lawsuits-card.tsx";
import { MeetingsCard } from "./meetings-card.tsx";
import { MoneyCard } from "./money-card.tsx";
import { PiecesCard } from "./pieces-card.tsx";
import { NoticesCard } from "./notices-card.tsx";
import { TasksCard } from "./tasks-card.tsx";
import type { Tone } from "../../../../../ui/tone.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const claims = UUID.test(id) ? await currentClaims() : null;
  const read = claims ? await readCaseTop(claims, id).catch(() => null) : null;
  return { title: read?.top ? t("case.title", { number: read.top.number }) : t("cases.title") };
}

const OWNER_TONE: Record<string, Tone> = {
  client: "info",
  firm: "warning",
  platform: "primary",
  court: "neutral",
  closed: "neutral",
};

function lineWords(line: CaseLine): string {
  const key = `line.${line.code}`;
  return casesHas(key) ? t(key) : t("line.unknown");
}

function Top({ top }: { top: CaseTop }) {
  const state = top.state;
  const closed = top.stage === "closed" || top.stage === "refused";
  return (
    <Card>
      <CardTitle icon={<HourglassIcon size={22} aria-hidden />} hint={t("case.now_hint")}>
        {t("case.now")}
      </CardTitle>
      {top.updating ? <StateLine doing={t("case.updating")} /> : null}
      {state ? (
        <>
          <p className="flex flex-wrap items-center gap-2">
            <Chip tone={OWNER_TONE[state.holder] ?? "neutral"}>
              {closed ? t(`stage.${top.stage}`) : t(`holder.${state.holder}`)}
            </Chip>
            <span className="text-text-secondary-dark text-sm">{t("case.since", { day: day(state.step_since) })}</span>
            {state.flags.includes("stagnant") ? <Chip tone="warning">{t("cases.stagnant")}</Chip> : null}
          </p>
          {state.lines.length === 0 ? (
            <p className="text-text-secondary-dark text-sm">{t("case.nothing_waits")}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {state.lines.map((line) => (
                <li
                  key={`${line.code}-${line.tab}`}
                  className="border-grey-100 flex flex-col gap-0.5 rounded-md border px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                >
                  <span className="text-text-primary text-sm font-semibold">{lineWords(line)}</span>
                  <span className="text-text-muted text-xs">
                    {t(`case.owner.${line.owner}`)}
                    {line.since ? ` · ${day(line.since)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </Card>
  );
}

const LINK_CODES = ["case_not_found", "case_ended", "author_missing", "link_not_found"] as const;

/** The lines of a case's state that say the client still owes documents, sent by their link. */
const CLIENT_OWES_DOCUMENTS: ReadonlySet<string> = new Set([
  "link_to_send",
  "link_ended",
  "link_not_opened",
  "client_documents",
  "client_dispensable",
]);

/** The client's link: what it is now, said here, and the acts on it in the island (parity CA-063, CA-064). */
function ClientLink({ top }: { top: CaseTop }) {
  const link = top.link;
  const closed = top.stage === "closed" || top.stage === "refused";
  const facts: string[] = [];
  if (link?.live) {
    facts.push(
      link.sent_at
        ? link.sent_how === "whatsapp"
          ? t("case.link.sent_whatsapp", { day: day(link.sent_at) })
          : t("case.link.sent", { day: day(link.sent_at) })
        : t("case.link.not_sent"),
    );
    facts.push(link.opened_at ? t("case.link.opened", { day: day(link.opened_at) }) : t("case.link.not_opened"));
    if (link.opens > 1 && link.last_at) facts.push(t("case.link.opens", { count: link.opens, day: day(link.last_at) }));
    facts.push(t("case.link.until", { day: day(link.expires_at) }));
  } else if (link?.ended_at && link.end_reason !== "renewed") {
    facts.push(t("case.link.ended", { day: day(link.ended_at) }));
  } else if (link && !link.ended_at) {
    facts.push(t("case.link.expired", { day: day(link.expires_at) }));
  }
  const author = top.people.find((p) => p.role === "author");
  // While the client still owes documents, who already has them sends them on the documents card (the user,
  // 2026-12-17): the client need not be asked for what is on the firm's desk.
  const clientOwesPapers = (top.state?.lines ?? []).some((line) => CLIENT_OWES_DOCUMENTS.has(line.code));
  return (
    <Card id="link">
      <CardTitle icon={<LinkSimpleIcon size={22} aria-hidden />} hint={t("case.link.hint")}>
        {t("case.link.title")}
      </CardTitle>
      {closed ? (
        <p className="text-text-secondary-dark text-sm">{t("error.case_ended")}</p>
      ) : (
        <LinkCard
          caseId={top.id}
          live={link?.live === true}
          phone={link?.phone ?? null}
          facts={facts}
          words={{
            none: t("case.link.none"),
            later: top.whatsapp_on ? t("case.link.auto") : t("case.link.later"),
            make: t("case.link.make"),
            making: t("case.link.making"),
            made: t("case.link.made"),
            address: t("case.link.address"),
            copy: t("case.link.copy"),
            copied: t("case.link.copied"),
            whatsapp: t("case.link.whatsapp"),
            message: t("case.link.message", {
              name: author?.name.split(" ")[0] ?? "",
              firm: top.firm,
              url: "{url}",
            }),
            renew: t("case.link.renew"),
            renewHint: t("case.link.renew_hint"),
            end: t("case.link.end"),
            ending: t("case.link.ending"),
            errors: casesRefusals(LINK_CODES),
            failed: t("error.failed"),
          }}
        />
      )}
      {!closed && clientOwesPapers ? (
        <a
          href="#documentos"
          className="text-primary-dark self-start text-sm font-semibold underline underline-offset-4"
        >
          {t("case.link.send_ourselves")}
        </a>
      ) : null}
    </Card>
  );
}

function Path({ top }: { top: CaseTop }) {
  const step = top.state?.step ?? null;
  const at = step ? CASE_STEPS.indexOf(step) : -1;
  return (
    <Card>
      <CardTitle icon={<CompassIcon size={22} aria-hidden />}>{t("case.path")}</CardTitle>
      <ol className="flex flex-wrap gap-2">
        {CASE_STEPS.map((s: CaseStep, i) => {
          const done = at >= 0 && i < at;
          const now = i === at;
          return (
            <li
              key={s}
              aria-current={now ? "step" : undefined}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold",
                now ? "border-primary bg-primary-tint text-text-primary" : "border-grey-100",
                done ? "text-text-secondary-dark" : now ? "" : "text-text-muted",
              )}
            >
              {t(`step.${s}`)}
              {done ? <span className="font-normal">· {t("case.step_done")}</span> : null}
              {now ? <span className="font-normal">· {t("case.step_now")}</span> : null}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function People({ top }: { top: CaseTop }) {
  return (
    <Card>
      <CardTitle icon={<UsersIcon size={22} aria-hidden />} aside={String(top.people.length)}>
        {t("case.people")}
      </CardTitle>
      <ul className="flex flex-col">
        {top.people.map((p) => (
          <li key={p.party} className="border-grey-100 flex flex-col gap-0.5 border-t py-3 first:border-t-0 first:pt-0">
            <span className="text-text-primary font-semibold">{p.name}</span>
            <span className="text-text-muted text-sm">
              {[
                t(`case.role.${p.role}`),
                p.cpf ? t("case.cpf", { cpf: cpf(p.cpf) }) : null,
                p.birth_date ? t("case.born", { day: day(p.birth_date) }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Summary({ top }: { top: CaseTop }) {
  const facts: [string, string][] = [
    [t("case.area"), top.area ?? ""],
    [t("case.origin"), t(`origin.${top.origin}`)],
    [t("case.stage"), `${t(`stage.${top.stage}`)} · ${day(top.stage_since)}`],
  ];
  return (
    <Card>
      <CardTitle icon={<ClipboardTextIcon size={22} aria-hidden />}>{t("case.summary")}</CardTitle>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label} className="flex flex-col gap-0.5">
            <dt className="text-text-muted text-xs">{label}</dt>
            <dd className="text-text-primary text-sm">{value}</dd>
          </div>
        ))}
      </dl>
      {top.lawsuits.map((lawsuit) => (
        <dl key={lawsuit.cnj} className="border-grey-100 grid gap-x-6 gap-y-3 border-t pt-3 sm:grid-cols-3">
          <div className="flex flex-col gap-0.5 sm:col-span-3">
            <dt className="text-text-muted text-xs">{t("case.lawsuit")}</dt>
            <dd className="text-text-primary text-sm font-semibold tabular-nums">
              {formatCnj(lawsuit.cnj) ?? lawsuit.cnj}
            </dd>
          </div>
          {(
            [
              [t("case.lawsuit_court"), lawsuit.court],
              [t("case.lawsuit_unit"), [lawsuit.unit, lawsuit.comarca].filter(Boolean).join(" · ")],
              [t("case.lawsuit_class"), lawsuit.class_name ?? ""],
              [t("case.lawsuit_filed"), lawsuit.filed_on ? day(`${lawsuit.filed_on}T12:00:00Z`) : ""],
            ] as const
          )
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label} className="flex flex-col gap-0.5">
                <dt className="text-text-muted text-xs">{label}</dt>
                <dd className="text-text-primary text-sm">{value}</dd>
              </div>
            ))}
        </dl>
      ))}
      {top.note ? (
        <div className="flex flex-col gap-0.5">
          <span className="text-text-muted text-xs">
            {t("case.note")} · {t("case.note_hint")}
          </span>
          <p className="text-text-primary text-sm whitespace-pre-line">{top.note}</p>
        </div>
      ) : null}
    </Card>
  );
}

const WHEN = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});

function kindWords(kind: string): string {
  const key = `timeline.kind.${kind}`;
  return casesHas(key) ? t(key) : t("timeline.kind.other");
}

function actorOf(event: CaseEvent): string {
  if (event.actor_type === "person") return event.actor ?? t("timeline.actor.person");
  return t(`timeline.actor.${event.actor_type}`);
}

/** The timeline of the case (parity CA-026): what happened in it, the newest first, twenty at a time. */
async function Timeline({ caseId, before }: { caseId: string; before: string | null }) {
  const claims = await currentClaims();
  const read = claims ? await readCaseTimeline(claims, caseId, before).catch(() => null) : null;
  if (!read || !read.viewer.ok) return <CardFailed title={t("timeline.title")} what={t("timeline.what")} />;
  const last = read.events.at(-1);
  return (
    <Card id="historico">
      <CardTitle icon={<ClockCounterClockwiseIcon size={22} aria-hidden />}>{t("timeline.title")}</CardTitle>
      {read.events.length === 0 ? (
        <p className="text-text-muted text-sm">{t("timeline.empty")}</p>
      ) : (
        <ol className="flex flex-col">
          {read.events.map((event) => (
            <li
              key={event.id}
              className="border-grey-100 flex flex-col gap-0.5 border-t py-2.5 first:border-t-0 sm:flex-row sm:items-baseline sm:gap-4"
            >
              <span className="text-text-muted w-32 shrink-0 text-xs tabular-nums">
                {WHEN.format(new Date(event.at))}
              </span>
              <span className="text-text-primary text-sm">{kindWords(event.kind)}</span>
              <span className="text-text-muted text-xs sm:ml-auto">{actorOf(event)}</span>
            </li>
          ))}
        </ol>
      )}
      {before || (last && read.events.length >= 20) ? (
        <p className="flex flex-wrap gap-4 text-sm">
          {before ? (
            <Link href={`/casos/${caseId}#historico`} className="text-primary font-semibold">
              {t("timeline.newest")}
            </Link>
          ) : null}
          {last && read.events.length >= 20 ? (
            <Link href={`/casos/${caseId}?antes=${last.id}#historico`} className="text-primary font-semibold">
              {t("timeline.older")}
            </Link>
          ) : null}
        </p>
      ) : null}
    </Card>
  );
}

export default async function CasePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const rawBefore = (await searchParams).antes;
  const before = typeof rawBefore === "string" && /^[0-9]{1,18}$/u.test(rawBefore) ? rawBefore : null;
  if (!UUID.test(id)) notFound();
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readCaseTop(claims, id).catch(() => null);
  const back = (
    <Link href="/casos" className="text-text-secondary-dark inline-flex items-center gap-1.5 text-sm no-underline">
      <ArrowLeftIcon size={16} aria-hidden />
      {t("case.back")}
    </Link>
  );
  if (!read || !read.viewer.ok) {
    return (
      <>
        {back}
        <CardFailed what={t("case.what")} />
      </>
    );
  }
  const top = read.top;
  if (!top) notFound();
  // The documents are their own read: when it fails, only their card says so.
  const [needs, papersRead] = await Promise.all([
    readCaseDocuments(claims, id).catch(() => null),
    readCasePapers(claims, id).catch(() => null),
  ]);
  const papers = papersRead?.papers ?? null;
  const who = top.people
    .filter((p) => p.role === "author")
    .map((p) => p.name)
    .join(", ");
  const opened = top.opened_by
    ? t("case.opened", { day: day(top.opened_at), name: top.opened_by })
    : t("case.opened_by_one", { day: day(top.opened_at) });
  return (
    <>
      {back}
      <PageHeader
        title={`${t("case.title", { number: top.number })}${who ? ` · ${who}` : ""}`}
        aside={<LiveLine words={liveWords()} />}
      />
      <p className="text-text-secondary-dark flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        {top.area ? <Chip>{top.area}</Chip> : null}
        <Chip tone="primary">{t(`stage.${top.stage}`)}</Chip>
        {top.is_test ? <Chip tone="info">{t("case.test")}</Chip> : null}
        <span>{opened}</span>
        <span>{top.responsible ? t("case.responsible", { name: top.responsible }) : t("case.no_responsible")}</span>
      </p>
      <Top top={top} />
      <ClientLink top={top} />
      <DocumentsCard caseId={top.id} needs={needs} />
      {papers === null || papers.length > 0 || top.state?.why === "documents_done" ? (
        <PapersCard caseId={top.id} papers={papers} setup={papersRead?.setup ?? null} />
      ) : null}
      <AccountCard
        caseId={top.id}
        claims={claims}
        asked={top.state?.lines.some((line) => line.card === "relato") ?? false}
      />
      <LawsuitsCard caseId={top.id} claims={claims} />
      <PiecesCard caseId={top.id} claims={claims} />
      <TasksCard caseId={top.id} caseNumber={top.number} claims={claims} />
      <CourtCard caseId={top.id} claims={claims} />
      <MeetingsCard caseId={top.id} claims={claims} />
      <NoticesCard caseId={top.id} claims={claims} />
      <MoneyCard caseId={top.id} claims={claims} />
      <div className="grid gap-6 lg:grid-cols-2">
        <People top={top} />
        <Summary top={top} />
      </div>
      <Path top={top} />
      <Timeline caseId={top.id} before={before} />
      <LiveTopics topics={["casos", "documentos", "conversas", "reunioes", "financeiro", "tarefas"]} />
    </>
  );
}
