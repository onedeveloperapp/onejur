// The client's account of what happened (parity CA-030, CA-031, CA-032): each account with who sent it, its audio to
// hear and its text (written, or transcribed by OneJur, which may err); the order of the facts OneJur wrote from them,
// with what is still missing and the questions that ask it, the other party and the place it read, beside the line that
// it may err; where the order waits for a person, the decision in place; and the firm's way to tell or send what the
// client told them. Its own read: when it fails, only this card says so.
import { ChatTextIcon } from "@phosphor-icons/react/ssr";
import {
  casesDay as day,
  casesHas as has,
  casesRefusals,
  casesWords as t,
  readCaseAccounts,
  type CaseAccount,
  type CaseAccounts,
} from "../../../../../domains/casos/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { objectStore } from "../../../../../infra/storage.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { StateLine } from "../../../../../ui/state-line.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
import {
  AccountActions,
  AnswerFor,
  GoOn,
  OrderDecision,
  type AccountWords,
  type AnswerForWords,
  type OrderDecisionWords,
} from "./account-actions.tsx";

const OPEN_SECONDS = 600;

const ACCOUNT_TONE: Record<CaseAccount["state"], Tone> = {
  transcribing: "primary",
  ready: "success",
  failed: "warning",
};

async function audioUrl(account: CaseAccount): Promise<string | null> {
  if (!account.file || account.file.state !== "stored") return null;
  const signed = await objectStore(account.file.bucket)
    .signDownload(account.file.path, OPEN_SECONDS, account.file.name)
    .catch(() => null);
  return signed?.ok ? signed.url : null;
}

function accountWords(): AccountWords {
  return {
    open: t("case.account.write"),
    label: t("case.account.label"),
    hint: t("case.account.hint"),
    send: t("case.account.send"),
    audio: t("case.account.audio"),
    saving: t("case.account.saving"),
    sent: t("case.account.sent"),
    audioSent: t("case.account.audio_sent"),
    short: t("case.account.short"),
    cancel: t("case.account.cancel"),
    failed: t("error.failed"),
    errors: casesRefusals([
      "account_text_invalid",
      "too_many_accounts",
      "type_not_allowed",
      "too_large",
      "case_not_found",
    ]),
  };
}

function decisionWords(): OrderDecisionWords {
  return {
    approve: t("case.order.approve"),
    ret: t("case.order.return"),
    reject: t("case.order.reject"),
    retLabel: t("case.order.return_label"),
    rejectLabel: t("case.order.reject_label"),
    confirmRet: t("case.order.return_confirm"),
    confirmReject: t("case.order.reject_confirm"),
    cancel: t("case.account.cancel"),
    saving: t("case.account.saving"),
    failed: t("error.failed"),
    errors: casesRefusals(["note_required", "order_not_waiting", "not_your_decision", "verdict_invalid"]),
  };
}

function answerForWords(): AnswerForWords {
  return {
    open: t("case.order.answer_for"),
    label: t("case.order.answer_label"),
    send: t("case.order.answer_send"),
    cancel: t("case.account.cancel"),
    saving: t("case.account.saving"),
    failed: t("error.failed"),
    errors: casesRefusals(["answer_invalid", "question_answered", "question_not_found", "case_not_found"]),
  };
}

function goOnWords() {
  return {
    label: t("case.order.go_on"),
    title: t("case.order.go_on_title"),
    line: t("case.order.go_on_line"),
    back: t("case.account.cancel"),
    saving: t("case.account.saving"),
    failed: t("error.failed"),
    errors: casesRefusals(["not_your_decision", "nothing_missing", "case_not_found"]),
  };
}

function sourceOf(account: CaseAccount): string {
  if (account.source === "link")
    return account.person ? t("case.account.by_client", { name: account.person }) : t("case.account.by_link");
  if (account.source === "firm")
    return account.by ? t("case.account.by_firm", { name: account.by }) : t("case.account.by_firm_unknown");
  return t("case.account.by_chat");
}

async function Account({ account }: { account: CaseAccount }) {
  const url = account.kind === "audio" ? await audioUrl(account) : null;
  const key = `case.account.failed.${account.failed_code ?? "other"}`;
  const failed = has(key) ? t(key) : t("case.account.failed.other");
  return (
    <li className="border-grey-100 flex flex-col gap-2 border-t pt-3 first:border-t-0 first:pt-0">
      <span className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-text-primary font-semibold">{sourceOf(account)}</span>
        <span className="text-text-muted">{day(account.created_at)}</span>
        <Chip tone={ACCOUNT_TONE[account.state]}>
          {account.kind === "audio" ? t(`case.account.state.audio_${account.state}`) : t("case.account.state.text")}
        </Chip>
      </span>
      {url ? <audio controls preload="none" src={url} className="w-full max-w-md" /> : null}
      {account.state === "failed" ? <p className="text-text-secondary-dark text-sm">{failed}</p> : null}
      {account.text ? (
        <p className="text-text-primary text-sm leading-relaxed whitespace-pre-line">{account.text}</p>
      ) : null}
    </li>
  );
}

function Order({ caseId, data }: { caseId: string; data: CaseAccounts }) {
  const order = data.order;
  // Whether the reader may go on without the answers: a sócio or an advogado (`api.case_accounts`).
  const canGoOn = data.can_go_on === true;
  if (!order) return null;
  if (order.state === "ordering") {
    return <p className="text-text-secondary-dark text-sm">{t("case.order.ordering")}</p>;
  }
  if (order.state === "failed") return <p className="text-text-secondary-dark text-sm">{t("case.order.failed")}</p>;
  if (order.state === "rejected") return <p className="text-text-secondary-dark text-sm">{t("case.order.rejected")}</p>;
  const lines = (order.chronology ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const questions = order.questions.filter((q): q is string => typeof q === "string");
  const open = data.answers.filter((answer) => !answer.answer);
  const answered = data.answers.filter((answer) => answer.answer);
  const clientConfirms =
    order.client_answer !== "contested" && order.state === "ready" && order.unanswered === false && open.length === 0;
  // What waits on someone comes first, with whose turn it is; the facts already set follow, in time.
  const waits: { tone: "attention" | "waiting"; line: string }[] = [];
  if (order.client_answer === "contested") waits.push({ tone: "attention", line: t("case.order.wait_contested") });
  if (order.state === "to_approve") waits.push({ tone: "attention", line: t("case.order.wait_approve") });
  if (open.length > 0 && !order.go_on_at) {
    waits.push({
      tone: "waiting",
      line:
        open.length === 1 ? t("case.order.wait_open_one") : t("case.order.wait_open", { count: String(open.length) }),
    });
  }
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-text-primary-dark text-base font-bold">{t("case.order.title")}</h3>
      {waits.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          {waits.map((wait) => (
            <StateLine key={wait.line} tone={wait.tone} doing={wait.line} />
          ))}
        </div>
      ) : null}
      {order.client_answer === "contested" ? (
        <div className="flex flex-col gap-1">
          <span className="text-text-primary text-sm font-semibold">{t("case.order.contested")}</span>
          <p className="text-text-secondary-dark text-sm whitespace-pre-line">{order.client_note}</p>
        </div>
      ) : null}
      {open.length > 0 && !order.go_on_at ? (
        <ul className="flex flex-col gap-3">
          {open.map((answer) => (
            <li key={answer.id} className="flex flex-col gap-0.5 text-sm">
              <span className="text-text-primary">{answer.question}</span>
              <span className="text-text-muted text-xs">{t("case.order.open")}</span>
              <AnswerFor caseId={caseId} question={answer.id} words={answerForWords()} />
            </li>
          ))}
        </ul>
      ) : data.answers.length === 0 && questions.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-text-primary text-sm font-semibold">{t("case.order.missing")}</span>
          <ul className="flex flex-col gap-1">
            {questions.map((question) => (
              <li key={question} className="text-text-secondary-dark text-sm">
                {question}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {order.go_on_at ? (
        <p className="text-text-secondary-dark text-sm">
          {t("case.order.went_on", { name: order.go_on_by ?? "", day: day(order.go_on_at) })}
        </p>
      ) : order.unanswered ? (
        <div className="flex flex-col gap-2">
          <p className="text-text-secondary-dark text-sm">{t("case.order.unanswered")}</p>
          {canGoOn ? <GoOn caseId={caseId} words={goOnWords()} /> : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <span className="text-text-primary text-sm font-semibold">{t("case.order.facts")}</span>
        <p className="text-text-muted text-xs">
          {order.state === "to_approve"
            ? t("case.order.to_approve")
            : order.decided_how === "person"
              ? t("case.order.by_person")
              : t("case.order.by_one")}
        </p>
        <ol className="border-grey-200 ml-1 flex flex-col gap-2 border-l pl-4">
          {lines.map((line, index) => (
            <li key={index} className="text-text-primary relative text-sm">
              <span aria-hidden className="bg-primary-fill absolute top-1.5 -left-[21px] size-2 rounded-full" />
              {line}
            </li>
          ))}
        </ol>
      </div>
      {order.opponent?.nome || order.place?.cidade ? (
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {order.opponent?.nome ? (
            <div className="flex flex-col gap-0.5">
              <dt className="text-text-muted text-xs">{t("case.order.opponent")}</dt>
              <dd className="text-text-primary">{order.opponent.nome}</dd>
            </div>
          ) : null}
          {order.place?.cidade ? (
            <div className="flex flex-col gap-0.5">
              <dt className="text-text-muted text-xs">{t("case.order.place")}</dt>
              <dd className="text-text-primary">
                {order.place.cidade}
                {order.place.uf ? `, ${order.place.uf}` : ""}
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {order.state === "to_approve" ? <OrderDecision caseId={caseId} words={decisionWords()} /> : null}
      {answered.length > 0 ? (
        <div className="flex flex-col gap-2">
          <span className="text-text-primary text-sm font-semibold">{t("case.order.answers")}</span>
          <ul className="flex flex-col gap-3">
            {answered.map((answer) => (
              <li key={answer.id} className="flex flex-col gap-0.5 text-sm">
                <span className="text-text-primary">{answer.question}</span>
                <span className="text-text-secondary-dark whitespace-pre-line">{answer.answer}</span>
                <span className="text-text-muted text-xs">
                  {answer.answered_by === "firm"
                    ? t("case.order.by_firm_answer")
                    : answer.channel === "whatsapp"
                      ? t("case.order.by_client_chat")
                      : t("case.order.by_client")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {order.client_answer === "confirmed" ? (
        <p className="text-text-secondary-dark text-sm">
          {t("case.order.confirmed", { day: day(order.client_at ?? order.state_since) })}
        </p>
      ) : clientConfirms ? (
        <p className="text-text-muted text-sm">{t("case.order.client_confirms")}</p>
      ) : null}
    </div>
  );
}

export async function AccountCard({ caseId, claims, asked }: { caseId: string; claims: Claims; asked: boolean }) {
  const data = await readCaseAccounts(claims, caseId).catch(() => undefined);
  if (data === undefined) return <CardFailed title={t("case.account.title")} what={t("case.account.what")} />;
  if (data === null) return null;
  const empty = data.accounts.length === 0;
  if (empty && asked === false) return null;
  return (
    <Card id="relato">
      <CardTitle icon={<ChatTextIcon size={22} aria-hidden />} hint={t("case.account.info")}>
        {t("case.account.title")}
      </CardTitle>
      {empty ? (
        <p className="text-text-secondary-dark text-sm">{t("case.account.none")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.accounts.map((account) => (
            <Account key={account.id} account={account} />
          ))}
        </ul>
      )}
      <Order caseId={caseId} data={data} />
      <AccountActions caseId={caseId} words={accountWords()} />
    </Card>
  );
}
