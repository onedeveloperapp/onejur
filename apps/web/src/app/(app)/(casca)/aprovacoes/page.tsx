// The decisions of the firm (parity TR-047, TR-048): /aprovacoes, out of the menu, opened by "Ver todas as decisões",
// for who reviews many in a row: the answers of the AI this page decides, and only those (a document's check, the order
// of an account's facts; every other answer waits on its own card of the case), the oldest first, 30 a page. A
// document's check speaks of the document (accept it, refuse it with the words the client reads, or turn the
// suggestion down, leaving the document to a person on the case); an order of the facts comes with the client's
// accounts beside it, and what was asked when the order before it was sent back. A card decided stays where it was,
// saying what came of it, until the person asks for the next ones; and the latest decided, one line each, with who and
// when. A support visit only reads.
import { CheckCircleIcon, ClockCounterClockwiseIcon, ScalesIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import type { ReactNode } from "react";
import { casesWords } from "../../../../domains/casos/index.ts";
import { readApprovals, type ApprovalItem } from "../../../../domains/ia/index.ts";
import {
  trabalhoHas,
  trabalhoRefusal,
  trabalhoWords as t,
  type TrabalhoKey,
} from "../../../../domains/trabalho/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { PageHeader } from "../../../../ui/page-header.tsx";
import type { Tone } from "../../../../ui/tone.ts";
import { ago } from "../../../../ui/words.ts";
import { DecisionActs, type DecisionWords } from "./decision-card.tsx";
import { DecisionQueue } from "./queue.tsx";

export const metadata = { title: t("approvals.title") };

const ERRORS = [
  "not_your_decision",
  "no_firm",
  "reason_required",
  "note_required",
  "not_revisable",
  "output_gone",
  "output_invalid",
  "approval_unknown",
];

/** What the queue reads of an order of the facts beside the answer (api.approvals_page). */
type QueueItem = ApprovalItem & {
  account?: { texts: string[]; returned: { note: string | null; cronologia: string | null } | null } | null;
};

function decisionWords(): DecisionWords {
  return {
    approve: t("approvals.approve"),
    approveEdited: t("approvals.approve_edited"),
    correct: t("approvals.correct"),
    reject: t("approvals.reject"),
    rejectReason: t("approvals.reject_reason"),
    returnIt: t("approvals.return"),
    returnNote: t("approvals.return_note"),
    confirm: t("approvals.confirm"),
    back: t("work.back"),
    acceptDoc: t("approvals.accept_doc"),
    refuseDoc: t("approvals.refuse_doc"),
    refuseDocReason: t("approvals.refuse_doc_reason"),
    refuseDocHint: t("approvals.refuse_doc_hint"),
    refuseDocConfirm: t("approvals.refuse_doc_confirm"),
    turnDown: t("approvals.turn_down"),
    turnDownReason: t("approvals.turn_down_reason"),
    turnDownHint: t("approvals.turn_down_hint"),
    turnDownConfirm: t("approvals.turn_down_confirm"),
    reasonShort: t("approvals.reason_short"),
    done: {
      docAccepted: t("approvals.done_doc_accepted"),
      docRefused: t("approvals.done_doc_refused"),
      docTurnedDown: t("approvals.done_doc_turned_down"),
      approved: t("approvals.done_approved"),
      edited: t("approvals.done_edited"),
      rejected: t("approvals.done_rejected"),
      returned: t("approvals.done_returned"),
    },
    doneBefore: t("approvals.done_before"),
    working: t("approvals.working"),
    failed: t("error.failed"),
    cannot: t("approvals.cannot"),
    saidCase: t("approvals.said_case", { time: "{time}", number: "{number}", what: "{what}" }),
    said: t("approvals.said", { time: "{time}", what: "{what}" }),
    errors: Object.fromEntries(ERRORS.map((code) => [code, trabalhoRefusal(code)])),
  };
}

const text = (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value : null);

/** Facts of different kinds, each under its name. */
function Facts({ facts }: { facts: [string, ReactNode][] }) {
  const shown = facts.filter(([, value]) => value);
  if (shown.length === 0) return null;
  return (
    <dl className="m-0 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
      {shown.map(([label, value]) => (
        <div key={label} className="flex min-w-0 flex-col">
          <dt className="text-text-muted text-xs">{label}</dt>
          <dd className="text-text-primary m-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DocumentBody({ item }: { item: QueueItem }) {
  const output = item.output ?? {};
  const accept = text(output.decisao) === "aceitar";
  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="text-text-primary font-semibold">
        {accept ? t("approvals.doc_accept") : t("approvals.doc_refuse")}
      </span>
      {text(output.motivo) ? <span className="text-text-secondary-dark">{text(output.motivo)}</span> : null}
      {item.document ? (
        <a className="text-primary self-start font-semibold" href={`/api/arquivos/${item.document.file_id}`}>
          {t("approvals.see_file")}
        </a>
      ) : null}
    </div>
  );
}

function AccountText({ texts }: { texts: string[] }) {
  return texts.length > 0 ? (
    <div className="flex flex-col gap-2">
      {texts.map((said, at) => (
        <p key={at} className="text-text-primary m-0 text-sm whitespace-pre-line">
          {said}
        </p>
      ))}
    </div>
  ) : (
    <p className="text-text-muted m-0 text-sm">{t("approvals.account_none")}</p>
  );
}

function ChronologyBody({ item }: { item: QueueItem }) {
  const proposal = text(item.output?.cronologia);
  const texts = item.account?.texts ?? [];
  const returned = item.account?.returned ?? null;
  const heading = "text-text-secondary-dark m-0 text-xs font-semibold";
  return (
    <div className="flex flex-col gap-3">
      {returned ? (
        <div className="bg-grey-50 flex flex-col gap-1 rounded-md px-3.5 py-3 text-sm">
          <span className={heading}>{t("approvals.returned_note")}</span>
          {returned.note ? <p className="text-text-primary m-0 whitespace-pre-line">{returned.note}</p> : null}
          {returned.cronologia ? (
            <details>
              <summary className="text-text-secondary-dark cursor-pointer">{t("approvals.returned_before")}</summary>
              <p className="text-text-muted m-0 mt-1 whitespace-pre-line">{returned.cronologia}</p>
            </details>
          ) : null}
        </div>
      ) : null}
      {/* On a phone the account folds above the proposal; on a wider screen the two sit side by side. */}
      <details className="md:hidden">
        <summary className="text-text-primary cursor-pointer text-sm font-semibold">{t("approvals.account")}</summary>
        <div className="mt-2">
          <AccountText texts={texts} />
        </div>
      </details>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="hidden min-w-0 flex-col gap-2 md:flex">
          <h3 className={heading}>{t("approvals.account")}</h3>
          <AccountText texts={texts} />
        </section>
        <section className="flex min-w-0 flex-col gap-2">
          <h3 className={heading}>{t("approvals.proposal")}</h3>
          <p className="text-text-primary m-0 text-sm whitespace-pre-line">{proposal ?? t("approvals.gone")}</p>
        </section>
      </div>
    </div>
  );
}

function ApprovalCard({ item, words }: { item: QueueItem; words: DecisionWords }) {
  const document = item.task === "caso.documento.conferencia";
  const kind = item.document?.kind ?? "";
  const caseHref = item.case_id ? `/casos/${item.case_id}` : null;
  const caseLink = caseHref
    ? {
        href: `${caseHref}#${document ? "documentos" : "relato"}`,
        label: document ? t("approvals.open_doc") : t("approvals.open_account"),
      }
    : null;
  return (
    <Card>
      <CardTitle icon={<ScalesIcon size={22} aria-hidden />} aside={ago(item.created_at)}>
        {item.task_name}
      </CardTitle>
      <Facts
        facts={[
          [
            t("approvals.case_label"),
            caseHref && item.case_number !== null ? (
              <Link className="text-text-primary hover:text-primary font-semibold" href={caseHref}>
                {item.case_number}
              </Link>
            ) : null,
          ],
          [t("approvals.client"), item.client],
          [t("approvals.document"), document && kind ? casesWords(`kind.${kind}` as never) : null],
        ]}
      />
      {document ? <DocumentBody item={item} /> : <ChronologyBody item={item} />}
      {item.output ? (
        <DecisionActs
          approval={item.id}
          kind={document ? "document" : "chronology"}
          canDecide={item.can_decide}
          revisable={item.revisable}
          output={item.output}
          caseNumber={item.case_number}
          caseLink={caseLink}
          words={words}
        />
      ) : caseLink ? (
        <Link className="text-primary self-start text-sm font-semibold" href={caseLink.href}>
          {caseLink.label}
        </Link>
      ) : null}
      <span className="text-text-muted text-xs">{t("approvals.may_err")}</span>
    </Card>
  );
}

const STATUS_TONE: Record<string, Tone> = {
  approved: "success",
  rejected: "neutral",
  returned: "primary",
  withdrawn: "neutral",
};

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const page = Math.max(1, Math.min(1000, Number.parseInt((await searchParams).pagina ?? "1", 10) || 1));
  const read = await readApprovals(claims, page).catch(() => null);
  const header = (
    <PageHeader title={t("approvals.title")} hint={t("approvals.hint")} aside={<LiveLine words={liveWords()} />} />
  );
  const queue = read?.viewer.ok ? read.queue : null;
  if (!queue) {
    return (
      <>
        {header}
        <CardFailed what={t("approvals.what")} />
      </>
    );
  }
  const pages = Math.max(1, Math.ceil(queue.total / 30));
  const statusWord = (status: string) =>
    trabalhoHas(`approvals.status.${status}`) ? t(`approvals.status.${status}` as TrabalhoKey) : status;
  const words = decisionWords();
  return (
    <>
      {header}
      {queue.total > 0 ? (
        <p className="text-text-secondary-dark m-0 text-sm">{t("approvals.count", { count: queue.total })}</p>
      ) : null}
      <DecisionQueue
        nextOnes={t("approvals.next_ones")}
        items={(queue.items as QueueItem[]).map((item) => ({
          id: item.id,
          node: <ApprovalCard item={item} words={words} />,
        }))}
        empty={
          <Card>
            <EmptyState
              icon={<CheckCircleIcon size={32} aria-hidden />}
              title={t("approvals.empty_title")}
              line={t("approvals.empty_line")}
              action={
                <span>
                  <ButtonLink variant="outline" href="/settings/autonomia">
                    {t("approvals.empty_action")}
                  </ButtonLink>
                </span>
              }
            />
          </Card>
        }
      />
      {pages > 1 ? (
        <nav className="flex gap-4 text-sm" aria-label={t("approvals.pages")}>
          {page > 1 ? (
            <Link className="text-primary font-semibold" href={`/aprovacoes?pagina=${page - 1}`}>
              {t("approvals.previous")}
            </Link>
          ) : null}
          <span className="text-text-muted">{t("approvals.page_of", { page, pages })}</span>
          {page < pages ? (
            <Link className="text-primary font-semibold" href={`/aprovacoes?pagina=${page + 1}`}>
              {t("approvals.next")}
            </Link>
          ) : null}
        </nav>
      ) : null}
      {queue.recent.length > 0 ? (
        <Card>
          <CardTitle icon={<ClockCounterClockwiseIcon size={22} aria-hidden />}>{t("approvals.recent")}</CardTitle>
          <ul className="m-0 flex list-none flex-col p-0">
            {queue.recent.map((row) => (
              <li
                key={row.id}
                className="border-grey-100 flex flex-col gap-1 border-t py-3 text-sm first:border-t-0 first:pt-0 sm:flex-row sm:items-start sm:justify-between sm:gap-3"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-text-primary font-semibold">{row.task_name}</span>
                  {row.case_id && row.case_number !== null ? (
                    <Link className="text-text-secondary-dark hover:text-primary" href={`/casos/${row.case_id}`}>
                      {t("approvals.case", { number: row.case_number })}
                    </Link>
                  ) : null}
                  <span className="text-text-muted text-xs">
                    {row.decided_by
                      ? t("approvals.recent_by", { name: row.decided_by, when: ago(row.decided_at) })
                      : ago(row.decided_at)}
                  </span>
                </span>
                <span className="shrink-0 self-start">
                  <Chip tone={row.edited ? "success" : (STATUS_TONE[row.status] ?? "neutral")}>
                    {row.edited ? t("approvals.status.edited") : statusWord(row.status)}
                  </Chip>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <LiveTopics topics={["atencao"]} />
    </>
  );
}
