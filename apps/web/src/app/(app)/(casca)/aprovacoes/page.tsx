// The decisions of the firm (parity TR-047, TR-048): /aprovacoes, out of the menu, opened by "Ver todas as decisões",
// for who reviews many in a row: every answer of the AI that waits for a person, the oldest first, 30 a page; a
// document's check and the order of an account's facts decided here; every other answer opens where it lives (never a
// piece's text here); and the latest decided, with who and when. A support visit only reads.
import { CheckCircleIcon, ClockCounterClockwiseIcon, ScalesIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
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
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { ago } from "../../../../ui/words.ts";
import { DecisionActs, type DecisionWords } from "./decision-card.tsx";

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
    done: t("approvals.done"),
    doneBefore: t("approvals.done_before"),
    working: t("approvals.working"),
    failed: t("error.failed"),
    cannot: t("approvals.cannot"),
    errors: Object.fromEntries(ERRORS.map((code) => [code, trabalhoRefusal(code)])),
  };
}

const text = (value: unknown) => (typeof value === "string" ? value : null);

function Body({ item }: { item: ApprovalItem }) {
  const output = item.output ?? {};
  if (item.task === "caso.documento.conferencia") {
    const accept = text(output.decisao) === "aceitar";
    const kind = item.document?.kind ?? "";
    return (
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-text-primary">
          {[
            kind ? casesWords(`kind.${kind}` as never) : null,
            accept ? t("approvals.doc_accept") : t("approvals.doc_refuse"),
          ]
            .filter(Boolean)
            .join(" · ")}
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
  if (item.task === "caso.relato.cronologia") {
    return (
      <p className="text-text-primary text-sm whitespace-pre-line">{text(output.cronologia) ?? t("approvals.gone")}</p>
    );
  }
  return <span className="text-text-secondary-dark text-sm">{t("approvals.elsewhere")}</span>;
}

function editableOf(item: ApprovalItem) {
  if (item.task !== "caso.relato.cronologia" || !item.output) return null;
  return { key: "cronologia", text: text(item.output.cronologia) ?? "", output: item.output };
}

function ApprovalCard({ item }: { item: ApprovalItem }) {
  const here = item.task === "caso.documento.conferencia" || item.task === "caso.relato.cronologia";
  return (
    <Card>
      <CardTitle icon={<ScalesIcon size={22} aria-hidden />} aside={ago(item.created_at)}>
        {item.task_name}
      </CardTitle>
      {item.case_id ? (
        <Link className="text-text-primary self-start text-sm font-semibold" href={`/casos/${item.case_id}`}>
          {[t("approvals.case", { number: item.case_number ?? "" }), item.client].filter(Boolean).join(" · ")}
        </Link>
      ) : null}
      <Body item={item} />
      {here && item.output ? (
        <DecisionActs
          approval={item.id}
          canDecide={item.can_decide}
          revisable={item.revisable}
          editable={editableOf(item)}
          words={decisionWords()}
        />
      ) : item.case_id ? (
        <Link className="text-primary self-start text-sm font-semibold" href={`/casos/${item.case_id}`}>
          {t("approvals.open_case")}
        </Link>
      ) : null}
      {here ? <span className="text-text-muted text-xs">{t("approvals.may_err")}</span> : null}
    </Card>
  );
}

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
  return (
    <>
      {header}
      {queue.items.length > 0 ? (
        <>
          <p className="text-text-secondary-dark text-sm">{t("approvals.count", { count: queue.total })}</p>
          {queue.items.map((item) => (
            <ApprovalCard key={item.id} item={item} />
          ))}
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
        </>
      ) : (
        <Card>
          <EmptyState
            icon={<CheckCircleIcon size={32} aria-hidden />}
            title={t("approvals.empty_title")}
            line={t("approvals.empty_line")}
          />
        </Card>
      )}
      {queue.recent.length > 0 ? (
        <Card>
          <CardTitle icon={<ClockCounterClockwiseIcon size={22} aria-hidden />}>{t("approvals.recent")}</CardTitle>
          <ul className="flex flex-col gap-1 text-sm">
            {queue.recent.map((row) => (
              <li key={row.id} className="text-text-secondary-dark">
                {[
                  row.task_name,
                  row.edited ? t("approvals.status.edited") : statusWord(row.status),
                  row.case_number ? t("approvals.case", { number: row.case_number }) : null,
                  row.decided_by,
                  ago(row.decided_at),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <LiveTopics topics={["atencao"]} />
    </>
  );
}
