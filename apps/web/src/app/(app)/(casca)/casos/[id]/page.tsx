// A case (parity CA-016, CA-021, CA-027, CA-009; docs/PLANO.md F3: the top in one transaction). Its head says the
// case's number, who it is for, its area and stage, who answers for it; the top says with whom the case is, since when
// and what waits for whom, each line named by the rule of the case (caso-v1) and placed where it is solved; then the
// path of the case, the people it is for and its summary. The page follows the firm's cases on its own.
import { ArrowLeftIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  casesDay as day,
  casesWords as t,
  readCaseDocuments,
  readCasePapers,
  readCaseTop,
} from "../../../../../domains/casos/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { renderedNow } from "../../../../../ui/time.ts";
import { CaseBody } from "./case-body.tsx";
import { CaseResponsible } from "./tasks-card.tsx";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const claims = UUID.test(id) ? await currentClaims() : null;
  const read = claims ? await readCaseTop(claims, id).catch(() => null) : null;
  return { title: read?.top ? t("case.title", { number: read.top.number }) : t("cases.title") };
}

export default async function CasePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const raw = await searchParams;
  const rawBefore = raw.antes;
  const aba = typeof raw.aba === "string" ? raw.aba : null;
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
      {/* A div, not a paragraph: who answers for the case opens its dialog from here. */}
      <div className="text-text-secondary-dark flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        {top.area ? <Chip>{top.area}</Chip> : null}
        <Chip tone="primary">{top.state ? t(`step.${top.state.step}`) : t(`stage.${top.stage}`)}</Chip>
        {top.is_test ? <Chip tone="info">{t("case.test")}</Chip> : null}
        <span>{opened}</span>
        <CaseResponsible caseId={top.id} claims={claims} />
      </div>
      <CaseBody
        top={top}
        claims={claims}
        needs={needs}
        papers={papers}
        setup={papersRead?.setup ?? null}
        before={before}
        aba={aba}
        now={renderedNow()}
      />
    </>
  );
}
