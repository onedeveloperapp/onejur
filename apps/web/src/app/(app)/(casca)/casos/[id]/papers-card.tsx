// The papers a client of the case signs (parity CA-047, CA-058): OneJur issues them on the firm's letterhead once the
// client's essential documents are accepted, and the card says it as OneJur's work, done, being done or waited for.
// What waits for the firm comes first: a paper the record could not fill says what is missing and where it is given,
// one whose issue failed offers to try again. An issued paper opens its PDF and shows its public code.
import { formatVerifyCode } from "@onejur/documents/codes";
import { SignatureIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  casesDay as day,
  casesRefusals,
  casesWords as t,
  type CasePaper,
  type CasosKey,
} from "../../../../../domains/casos/index.ts";
import { objectStore } from "../../../../../infra/storage.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
import { PaperActions, type PaperWords } from "./paper-actions.tsx";

/** Long enough to open the file, short enough not to be passed on. */
const OPEN_SECONDS = 600;

const STATE_TONE: Record<CasePaper["state"], Tone> = {
  incomplete: "warning",
  failed: "warning",
  issuing: "primary",
  issued: "success",
  cancelled: "neutral",
};

/** What waits for the firm first, then OneJur's work, then what is settled. */
const ORDER: Record<CasePaper["state"], number> = { incomplete: 0, failed: 1, issuing: 2, issued: 3, cancelled: 4 };

const PAPER_CODES = ["paper_not_found", "paper_settled", "reason_required"] as const;

function paperWords(): PaperWords {
  return {
    retry: t("case.papers.retry"),
    cancel: t("case.papers.cancel"),
    back: t("case.docs.cancel"),
    reason: t("case.papers.reason"),
    reasonHint: t("case.papers.reason_hint"),
    confirm: t("case.papers.confirm_cancel"),
    saving: t("case.docs.saving"),
    retried: t("case.papers.retried"),
    cancelled: t("case.papers.cancelled_now"),
    errors: { ...casesRefusals(PAPER_CODES), reason_required: t("case.papers.reason_required") },
    failed: t("error.failed"),
  };
}

async function openUrl(paper: CasePaper): Promise<string | null> {
  const file = paper.document?.file;
  if (!file || file.state !== "stored") return null;
  const signed = await objectStore(file.bucket)
    .signDownload(file.path, OPEN_SECONDS, file.name)
    .catch(() => null);
  return signed?.ok ? signed.url : null;
}

/** What is missing, each where it is given. */
function Missing({ paper }: { paper: CasePaper }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {(paper.missing ?? []).map((what) => (
        <li key={what} className="text-text-primary flex items-start gap-2 text-sm">
          <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
          <span>
            {t(`case.papers.missing.${what}` as CasosKey, { name: paper.person })}
            {what === "attorneys" ? (
              <>
                {" "}
                <Link href="/equipe" className="text-primary-dark font-semibold underline underline-offset-4">
                  {t("case.papers.to_team")}
                </Link>
              </>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

async function Paper({ caseId, paper, words }: { caseId: string; paper: CasePaper; words: PaperWords }) {
  const url = await openUrl(paper);
  const document = paper.document;
  return (
    <li className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-text-primary text-base font-bold">{t(`case.papers.kind.${paper.kind}` as CasosKey)}</span>
        <span className="text-text-muted text-xs">{paper.person}</span>
        <Chip tone={STATE_TONE[paper.state]} className="sm:ml-auto">
          {t(`case.papers.state.${paper.state}` as CasosKey)}
        </Chip>
      </div>
      <div className="border-grey-100 flex flex-col gap-2 rounded-md border px-3.5 py-3">
        {paper.state === "issuing" ? (
          <p className="text-text-primary m-0 text-sm font-semibold">{t("case.papers.issuing")}</p>
        ) : null}
        {paper.state === "incomplete" ? (
          <>
            <p className="text-text-primary m-0 text-sm font-semibold">{t("case.papers.incomplete")}</p>
            <Missing paper={paper} />
          </>
        ) : null}
        {paper.state === "failed" ? (
          <p className="text-text-primary m-0 text-sm font-semibold">
            {paper.problem === "origin_missing" ? t("case.papers.failed_origin") : t("case.papers.failed")}
          </p>
        ) : null}
        {paper.state === "cancelled" ? (
          <p className="text-text-primary m-0 text-sm">
            {t("case.papers.cancelled", { name: paper.cancelled_by ?? "", reason: paper.cancel_reason ?? "" })}
          </p>
        ) : null}
        {document && paper.state === "issued" ? (
          <>
            <p className="text-text-primary m-0 text-sm font-semibold">
              {t("case.papers.issued", { day: day(document.issued_at) })}
            </p>
            <p className="text-text-secondary-dark m-0 text-sm">{t("case.papers.check_it")}</p>
            <p className="text-text-muted m-0 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              <span>{t("case.papers.code", { code: formatVerifyCode(document.code) })}</span>
              {document.version > 1 ? <span>{t("case.papers.version", { version: document.version })}</span> : null}
              <span>{t(`case.papers.model.${paper.model}` as CasosKey)}</span>
            </p>
          </>
        ) : null}
        <div className="flex flex-wrap items-start gap-3">
          {url ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary-dark inline-flex h-9 items-center text-sm font-semibold underline underline-offset-4"
            >
              {t("case.papers.open")}
            </a>
          ) : null}
          {paper.state !== "cancelled" ? (
            <PaperActions
              caseId={caseId}
              paper={paper.id}
              retry={paper.state === "incomplete" || paper.state === "failed"}
              words={words}
            />
          ) : null}
        </div>
      </div>
    </li>
  );
}

export async function PapersCard({ caseId, papers }: { caseId: string; papers: CasePaper[] | null }) {
  if (papers === null) return <CardFailed what={t("case.papers.title")} />;
  const words = paperWords();
  const sorted = [...papers].sort((a, b) => ORDER[a.state] - ORDER[b.state]);
  return (
    <Card id="papeis">
      <CardTitle icon={<SignatureIcon size={22} aria-hidden />} hint={t("case.papers.hint")}>
        {t("case.papers.title")}
      </CardTitle>
      {sorted.length === 0 ? (
        <p className="text-text-secondary-dark text-sm">{t("case.papers.empty")}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-5 p-0">
          {sorted.map((paper) => (
            <Paper key={paper.id} caseId={caseId} paper={paper} words={words} />
          ))}
        </ul>
      )}
    </Card>
  );
}
