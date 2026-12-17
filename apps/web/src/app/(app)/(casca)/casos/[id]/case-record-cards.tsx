// The people of a case, its summary and its timeline (parity CA-026; the review of 2026-12-17, caso-24, caso-27,
// caso-28, caso-32). The people show a CPF by its middle, each name leading to the person's page, the head counting
// what it counts ("2 pessoas"). The summary says only what no other card says (the lawsuits are in Processos) and hides
// a fact with no value. The timeline is the newest first, twenty at a time, and its empty state says what comes.
import { ClipboardTextIcon, ClockCounterClockwiseIcon, UsersIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  casesCpfMiddle as cpfMiddle,
  casesDay as day,
  casesHas,
  casesWords as t,
  readCaseTimeline,
  type CaseEvent,
  type CaseTop,
} from "../../../../../domains/casos/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";

export function People({ top }: { top: CaseTop }) {
  const count = top.people.length;
  return (
    <Card id="pessoas">
      <CardTitle
        icon={<UsersIcon size={22} aria-hidden />}
        aside={count === 1 ? t("case.people_count_one") : t("case.people_count", { count })}
      >
        {t("case.people")}
      </CardTitle>
      <ul className="flex flex-col">
        {top.people.map((p) => (
          <li key={p.party} className="border-grey-100 flex flex-col gap-0.5 border-t py-3 first:border-t-0 first:pt-0">
            <Link href={`/pessoas/${p.id}`} className="text-text-primary font-semibold">
              {p.name}
            </Link>
            <span className="text-text-muted text-sm">
              {[
                t(`case.role.${p.role}`),
                p.cpf ? t("case.cpf", { cpf: cpfMiddle(p.cpf) }) : null,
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

export function Summary({ top }: { top: CaseTop }) {
  const facts: [string, string][] = [
    [t("case.area"), top.area ?? ""],
    [t("case.origin"), t(`origin.${top.origin}`)],
    [t("case.stage"), `${t(`stage.${top.stage}`)} · ${day(top.stage_since)}`],
  ];
  return (
    <Card id="resumo">
      <CardTitle icon={<ClipboardTextIcon size={22} aria-hidden />}>{t("case.summary")}</CardTitle>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
        {facts
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5">
              <dt className="text-text-muted text-xs">{label}</dt>
              <dd className="text-text-primary text-sm">{value}</dd>
            </div>
          ))}
      </dl>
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
export async function Timeline({ caseId, before }: { caseId: string; before: string | null }) {
  const claims = await currentClaims();
  const read = claims ? await readCaseTimeline(claims, caseId, before).catch(() => null) : null;
  if (!read || !read.viewer.ok) return <CardFailed title={t("timeline.title")} what={t("timeline.what")} />;
  const last = read.events.at(-1);
  return (
    <Card id="historico">
      <CardTitle icon={<ClockCounterClockwiseIcon size={22} aria-hidden />}>{t("timeline.title")}</CardTitle>
      {read.events.length === 0 ? (
        <EmptyState
          icon={<ClockCounterClockwiseIcon size={28} />}
          title={t("timeline.empty")}
          line={t("timeline.empty_line")}
        />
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
            <Link href={`/casos/${caseId}?aba=historico#historico`} className="text-primary font-semibold">
              {t("timeline.newest")}
            </Link>
          ) : null}
          {last && read.events.length >= 20 ? (
            <Link
              href={`/casos/${caseId}?aba=historico&antes=${last.id}#historico`}
              className="text-primary font-semibold"
            >
              {t("timeline.older")}
            </Link>
          ) : null}
        </p>
      ) : null}
    </Card>
  );
}
