// The papers a client of the case signs (parity CA-047, CA-058): OneJur issues them on the firm's letterhead once the
// client's essential documents are accepted, and the card says it as OneJur's work, done, being done or waited for.
// What waits for the firm comes first: a paper the record could not fill says what is missing and where it is given,
// one whose issue failed offers to try again. An issued paper opens its PDF and shows its public code, and below it
// where its signature stands (parity CA-049, CA-050): sent by OneJur alone or by a person, waiting for the client,
// signed with its file kept, or stopped with what a person does next; with no signature account, where one is
// connected.
import { formatVerifyCode } from "@onejur/documents/codes";
import { SignatureIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  casesDay as day,
  casesRefusals,
  casesWords as t,
  type CaseEnvelope,
  type CasePaper,
  type CasosKey,
  type SignatureSetup,
} from "../../../../../domains/casos/index.ts";
import { objectStore } from "../../../../../infra/storage.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
import { PaperActions, type PaperWords } from "./paper-actions.tsx";
import { SignatureActions, type SignatureWords } from "./signature-actions.tsx";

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

/** Where an issued paper's signature stands, as its chip says it. */
type SignStand = "no_account" | "to_send" | "will_send" | CaseEnvelope["state"];

const SIGN_TONE: Record<SignStand, Tone> = {
  no_account: "warning",
  to_send: "warning",
  will_send: "primary",
  reserved: "primary",
  open: "primary",
  signed: "success",
  refused: "warning",
  expired: "warning",
  cancelled: "warning",
  uncertain: "warning",
  failed: "warning",
};

/** A request that ended or got stuck waits for a person to send it again. */
const STOPPED = new Set<CaseEnvelope["state"]>(["refused", "expired", "cancelled", "uncertain", "failed"]);

function standOf(paper: CasePaper, setup: SignatureSetup | null): SignStand {
  if (paper.envelope) return paper.envelope.state;
  if (!setup?.method) return "no_account";
  return setup.mode === "auto" ? "will_send" : "to_send";
}

const SIGN_CODES = [
  "paper_not_found",
  "paper_not_issued",
  "paper_signed",
  "signature_live",
  "no_signature_account",
  "signature_not_found",
  "signature_ended",
  "signature_not_open",
] as const;

function signatureWords(): SignatureWords {
  return {
    send: t("case.sign.send"),
    sendAgain: t("case.sign.send_again"),
    refresh: t("case.sign.refresh"),
    cancel: t("case.sign.cancel"),
    back: t("case.docs.cancel"),
    reason: t("case.sign.reason"),
    reasonHint: t("case.sign.reason_hint"),
    confirm: t("case.sign.confirm_cancel"),
    saving: t("case.docs.saving"),
    sent: t("case.sign.sent_now"),
    refreshed: t("case.sign.refreshed"),
    cancelled: t("case.sign.cancelled_now"),
    errors: { ...casesRefusals(SIGN_CODES), reason_required: t("case.sign.reason_required") },
    failed: t("error.failed"),
  };
}

async function signedUrl(envelope: CaseEnvelope | null): Promise<string | null> {
  const file = envelope?.signed;
  if (!file) return null;
  const signed = await objectStore(file.bucket)
    .signDownload(file.path, OPEN_SECONDS, file.name)
    .catch(() => null);
  return signed?.ok ? signed.url : null;
}

/**
 * The platform as a sentence takes it, each with its own article: "pela ZapSign", "na D4Sign", "do simulador de
 * assinatura", and "A ZapSign" to open a sentence.
 */
interface Platform {
  via: string;
  at: string;
  of: string;
  who: string;
}

function platformOf(method: string): Platform {
  return {
    via: t(`case.sign.via.${method}` as CasosKey),
    at: t(`case.sign.at.${method}` as CasosKey),
    of: t(`case.sign.of.${method}` as CasosKey),
    who: t(`case.sign.who.${method}` as CasosKey),
  };
}

/** What failed, in the words of who acts on it. */
function failedLine(envelope: CaseEnvelope, platform: Platform, person: string): string {
  const { who, at } = platform;
  switch (envelope.problem) {
    case "account_refused":
    case "account_unavailable":
    case "account_missing":
      return t("case.sign.failed_account", { who });
    case "signer_email_missing":
      return t("case.sign.failed_email", { who, name: person });
    case "signer_email_shared":
      return t("case.sign.failed_email_shared", { who });
    // A 402 is the plan the account lacks; one recorded before the provider named it is the bare status.
    case "provider_plan_missing":
    case "provider_402":
      return t("case.sign.failed_plan", { who, at });
    default:
      return t("case.sign.failed", { who });
  }
}

/** The signature of an issued paper: where it stands and what a person may do. */
async function Signature({
  caseId,
  paper,
  setup,
  words,
}: {
  caseId: string;
  paper: CasePaper;
  setup: SignatureSetup | null;
  words: SignatureWords;
}) {
  const envelope = paper.envelope;
  const stand = standOf(paper, setup);
  const platform = platformOf(envelope?.method ?? setup?.method ?? "simulador");
  const { via } = platform;
  const url = await signedUrl(envelope);
  const signer = envelope?.signers[0];
  let lines: string[] = [];
  switch (stand) {
    case "no_account":
      lines = [t("case.sign.no_account"), setup?.can_connect ? "" : t("case.sign.no_account_ask")];
      break;
    case "to_send":
      lines = [t("case.sign.to_send", { via })];
      break;
    case "will_send":
      lines = [t("case.sign.will_send", { via })];
      break;
    case "reserved":
      lines = [t("case.sign.sending", { via })];
      break;
    case "open":
      lines = [
        envelope!.asked_by
          ? t("case.sign.open_by", { via, day: day(envelope!.created_at), name: envelope!.asked_by })
          : t("case.sign.open_alone", { via, day: day(envelope!.created_at) }),
        t("case.sign.waiting", { name: signer?.name ?? paper.person }),
      ];
      break;
    case "signed":
      lines = [
        t("case.sign.signed", {
          name: signer?.name ?? paper.person,
          day: day(envelope!.signed?.at ?? envelope!.state_since),
        }),
      ];
      break;
    case "refused":
      lines = [t("case.sign.refused", { name: signer?.name ?? paper.person, at: platform.at })];
      break;
    case "expired":
      lines = [t("case.sign.expired")];
      break;
    case "cancelled":
      lines = [t("case.sign.cancelled", { name: envelope!.cancelled_by ?? "", reason: envelope!.cancel_reason ?? "" })];
      break;
    case "uncertain":
      lines = [t("case.sign.uncertain", { of: platform.of })];
      break;
    case "failed":
      lines = [failedLine(envelope!, platform, paper.person)];
      break;
  }
  const stopped = envelope ? STOPPED.has(envelope.state) : false;
  const send = stand === "to_send" ? "first" : stopped && setup?.method ? "again" : null;
  return (
    <div className="border-grey-100 flex flex-col gap-2 border-t pt-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-text-secondary-dark text-sm font-bold">{t("case.sign.title")}</span>
        <Chip tone={SIGN_TONE[stand]}>{t(`case.sign.state.${stand}` as CasosKey)}</Chip>
      </div>
      {lines.filter(Boolean).map((line, i) => (
        <p
          key={i}
          className={`m-0 text-sm ${i === 0 ? "text-text-primary font-semibold" : "text-text-secondary-dark"}`}
        >
          {line}
        </p>
      ))}
      {stand === "no_account" && setup?.can_connect ? (
        <p className="m-0 text-sm">
          <Link href="/settings/conexoes" className="text-primary-dark font-semibold underline underline-offset-4">
            {t("case.sign.connect")}
          </Link>
        </p>
      ) : null}
      {envelope?.signed ? (
        // The hash folded under its name (the review of 2026-12-17, caso-30): whole, it ran over several lines of a phone.
        <details className="text-xs">
          <summary className="text-text-muted cursor-pointer">{t("case.sign.hash_title")}</summary>
          <p className="text-text-primary m-0 mt-1 font-mono break-all">{envelope.signed.sha256}</p>
        </details>
      ) : null}
      <div className="flex flex-wrap items-start gap-3">
        {url ? (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary-dark inline-flex h-9 items-center text-sm font-semibold underline underline-offset-4"
          >
            {t("case.sign.open_signed")}
          </a>
        ) : null}
        {/* A request sent again is a new envelope: the island starts over, so what it said of the last act never
            stands beside the new request's own state (a "sent" over a refusal that came after it). */}
        <SignatureActions
          key={envelope?.id ?? paper.id}
          caseId={caseId}
          paper={paper.id}
          envelope={envelope?.id ?? null}
          send={send}
          refresh={envelope?.state === "open"}
          cancel={envelope?.state === "open" || envelope?.state === "reserved" || envelope?.state === "uncertain"}
          words={words}
        />
      </div>
    </div>
  );
}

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

async function Paper({
  caseId,
  paper,
  setup,
  words,
  signWords,
}: {
  caseId: string;
  paper: CasePaper;
  setup: SignatureSetup | null;
  words: PaperWords;
  signWords: SignatureWords;
}) {
  const url = await openUrl(paper);
  const document = paper.document;
  const signed = paper.envelope?.state === "signed";
  return (
    <li className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-text-primary text-base font-bold">{t(`case.papers.kind.${paper.kind}` as CasosKey)}</span>
        <span className="text-text-muted text-xs">{paper.person}</span>
        <Chip tone={STATE_TONE[paper.state]} className="sm:ml-auto">
          {signed ? t("case.sign.state.signed") : t(`case.papers.state.${paper.state}` as CasosKey)}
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
          {paper.state !== "cancelled" && paper.envelope?.state !== "signed" ? (
            <PaperActions
              caseId={caseId}
              paper={paper.id}
              retry={paper.state === "incomplete" || paper.state === "failed"}
              words={words}
            />
          ) : null}
        </div>
        {paper.state === "issued" ? <Signature caseId={caseId} paper={paper} setup={setup} words={signWords} /> : null}
      </div>
    </li>
  );
}

export async function PapersCard({
  caseId,
  papers,
  setup,
}: {
  caseId: string;
  papers: CasePaper[] | null;
  setup: SignatureSetup | null;
}) {
  if (papers === null) return <CardFailed what={t("case.papers.title")} />;
  const words = paperWords();
  const signWords = signatureWords();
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
            <Paper key={paper.id} caseId={caseId} paper={paper} setup={setup} words={words} signWords={signWords} />
          ))}
        </ul>
      )}
    </Card>
  );
}
