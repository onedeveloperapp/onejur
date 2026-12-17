// The documents of a case (parity CA-036, CA-037, CA-040): what the case asks of its client and what answered it. The
// card shows first what waits for a person of the firm, then OneJur's work, then what is settled; each document says
// what OneJur did with it, beside the line that it may err, opens its file, and lets a person decide or change it. A
// document still owed can be sent by the person who already has it in hand (the user, 2026-12-17), checked by OneJur
// as the client's own.
import { FilesIcon } from "@phosphor-icons/react/ssr";
import {
  casesDay as day,
  casesRefusals,
  casesWords as t,
  type CaseDocument,
  type CaseNeed,
  type CasosKey,
} from "../../../../../domains/casos/index.ts";
import { objectStore } from "../../../../../infra/storage.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
import { DocumentDecision, type DecisionWords } from "./document-decision.tsx";
import { SendForClient, type SendForClientWords } from "./send-for-client.tsx";

/** Long enough to open the file, short enough not to be passed on. */
const OPEN_SECONDS = 600;

const STATE_TONE: Record<CaseNeed["state"], Tone> = {
  owed: "info",
  sending: "info",
  checking: "primary",
  to_decide: "warning",
  accepted: "success",
  refused: "info",
  not_have: "neutral",
};

/** The order a person reads the card in: what waits for them, OneJur's work, the client's, what is settled. */
const ORDER: Record<CaseNeed["state"], number> = {
  to_decide: 0,
  checking: 1,
  sending: 2,
  refused: 3,
  owed: 4,
  accepted: 5,
  not_have: 6,
};

const DECIDE_CODES = ["document_not_found", "document_busy", "reason_required"] as const;

const UPLOAD_CODES = [
  "type_not_allowed",
  "too_large",
  "need_done",
  "need_not_found",
  "reservation_expired",
  "storage_unavailable",
  "case_not_found",
] as const;

/** A need the firm may still answer with a document it has: nothing on its way and nothing accepted. */
const SENDABLE: ReadonlySet<CaseNeed["state"]> = new Set(["owed", "refused", "not_have"]);

function sendWords(): SendForClientWords {
  return {
    send: t("case.docs.send"),
    sendOther: t("case.docs.send_other"),
    sending: t("case.docs.sending"),
    sent: t("case.docs.sent_now"),
    failed: t("error.failed"),
    errors: casesRefusals(UPLOAD_CODES),
  };
}

function decisionWords(): DecisionWords {
  return {
    accept: t("case.docs.accept"),
    refuse: t("case.docs.refuse"),
    change: t("case.docs.change"),
    cancel: t("case.docs.cancel"),
    reason: t("case.docs.reason"),
    reasonHint: t("case.docs.reason_hint"),
    saving: t("case.docs.saving"),
    accepted: t("case.docs.accepted_now"),
    refused: t("case.docs.refused_now"),
    errors: casesRefusals(DECIDE_CODES),
    failed: t("error.failed"),
  };
}

/** What happened to a document, in a sentence: who decided and when, or what waits. */
function said(document: CaseDocument): string {
  const reason = document.reason ?? "";
  if (document.state === "accepted" || document.state === "refused") {
    const at = day(document.decided_at ?? document.sent_at);
    if (document.decided_how === "onejur") {
      return document.state === "accepted"
        ? t("case.docs.onejur_accepted", { day: at })
        : t("case.docs.onejur_refused", { day: at, reason });
    }
    const name = document.decided_by ?? "";
    return document.state === "accepted"
      ? t("case.docs.person_accepted", { name, day: at })
      : t("case.docs.person_refused", { name, day: at, reason });
  }
  if (document.state === "failed") {
    if (document.failed_code === "format_unread") return t("case.docs.failed_format");
    if (document.failed_code === "image_too_large") return t("case.docs.failed_size");
    return t("case.docs.failed");
  }
  if (document.state === "to_decide") {
    return document.suggestion === "refuse" ? t("case.docs.suggest_refuse", { reason }) : t("case.docs.suggest_accept");
  }
  return t("case.docs.checking");
}

async function openUrl(document: CaseDocument): Promise<string | null> {
  if (document.file.state !== "stored") return null;
  const signed = await objectStore(document.file.bucket)
    .signDownload(document.file.path, OPEN_SECONDS, document.file.name)
    .catch(() => null);
  return signed?.ok ? signed.url : null;
}

async function Document({ caseId, document, words }: { caseId: string; document: CaseDocument; words: DecisionWords }) {
  const url = await openUrl(document);
  const waits = document.state === "to_decide" || document.state === "failed";
  const decided = document.state === "accepted" || document.state === "refused";
  return (
    <div className="border-grey-100 flex flex-col gap-2 rounded-md border px-3.5 py-3">
      <p className="text-text-primary m-0 text-sm font-semibold">{said(document)}</p>
      {document.state === "to_decide" && document.hold ? (
        <p className="text-text-primary m-0 text-sm">
          {t(`case.docs.hold.${document.hold}` as CasosKey, { name: document.name_on_document ?? "" })}
        </p>
      ) : null}
      {document.note ? <p className="text-text-secondary-dark m-0 text-sm">{document.note}</p> : null}
      <p className="text-text-muted m-0 flex flex-wrap gap-x-3 gap-y-1 text-xs">
        <span>
          {document.source === "firm" && document.sent_by
            ? t("case.docs.sent_by", { name: document.sent_by, day: day(document.sent_at) })
            : t("case.docs.sent", { day: day(document.sent_at) })}
        </span>
        {document.identified ? <span>{t("case.docs.read_as", { what: document.identified })}</span> : null}
        {document.decided_how !== "person" && document.state !== "checking" && document.state !== "failed" ? (
          <span>{t("case.docs.may_err")}</span>
        ) : null}
      </p>
      <div className="flex flex-wrap items-start gap-3">
        {url ? (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary-dark inline-flex h-9 items-center text-sm font-semibold underline underline-offset-4"
          >
            {t("case.docs.open")}
          </a>
        ) : null}
        {waits || decided ? (
          <DocumentDecision
            caseId={caseId}
            document={document.id}
            open={waits}
            reason={document.suggestion === "refuse" ? (document.reason ?? "") : ""}
            words={words}
          />
        ) : null}
      </div>
    </div>
  );
}

function needTitle(need: CaseNeed): string {
  return need.name ?? t(`kind.${need.kind}` as CasosKey);
}

export async function DocumentsCard({ caseId, needs }: { caseId: string; needs: CaseNeed[] | null }) {
  if (needs === null) return <CardFailed what={t("case.docs.title")} />;
  const words = decisionWords();
  const send = sendWords();
  const sorted = [...needs].sort((a, b) => ORDER[a.state] - ORDER[b.state]);
  return (
    <Card id="documentos">
      <CardTitle icon={<FilesIcon size={22} aria-hidden />} hint={t("case.docs.hint")}>
        {t("case.docs.title")}
      </CardTitle>
      {sorted.length === 0 ? (
        <p className="text-text-secondary-dark text-sm">{t("case.docs.empty")}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-5 p-0">
          {sorted.map((need) => (
            <li key={need.id} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-text-primary text-base font-bold">{needTitle(need)}</span>
                <span className="text-text-muted text-xs">
                  {need.person ?? t("case.docs.of_case")} ·{" "}
                  {need.essential ? t("case.docs.essential") : t("case.docs.optional")}
                </span>
                <Chip tone={STATE_TONE[need.state]} className="sm:ml-auto">
                  {t(`need.state.${need.state}` as CasosKey)}
                </Chip>
              </div>
              {need.documents.length === 0 ? (
                <p className="text-text-muted m-0 text-sm">{t("case.docs.none_sent")}</p>
              ) : (
                need.documents.map((document) => (
                  <Document key={document.id} caseId={caseId} document={document} words={words} />
                ))
              )}
              {SENDABLE.has(need.state) ? (
                <SendForClient
                  caseId={caseId}
                  need={need.id}
                  again={need.documents.length > 0}
                  label={t("case.docs.send_label", { what: needTitle(need) })}
                  words={send}
                />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
