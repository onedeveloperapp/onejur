// The client's page by token (parity CA-063, CA-066, CA-067; docs/PLANO.md 4.3: one read, the token resolved once):
// in the firm's brand alone, never OneJur's name, read on a phone first. The client sees their case, named by its area
// and never by the firm's number for it, with whom it is now, and what comes; once a lawsuit is in court, its next
// hearing with how to attend it, then the lawsuit with its latest movements in the court's words and, under them, the
// warning against the scam of the false lawyer, since that is when the number is public. A link that ended or expired
// says so and opens the firm's WhatsApp to ask for a new one; one that opens nothing says to check the address. A
// messenger's preview robot gets a page with nothing of the case and its visit is not counted.
import type { Metadata } from "next";
import { LOCALE } from "@onejur/content";
import { drawsOnLight } from "@onejur/documents/brand";
import { clientNow, OWED_STATES as OWED } from "@onejur/rules/cliente-agora";
import { formatCnj } from "@onejur/rules/cnj";
import { headers } from "next/headers";
import {
  casesDay as day,
  casesWords as t,
  readLinkView,
  type CasosKey,
  type LinkNeed,
} from "../../../../domains/casos/index.ts";
import { Closed, Frame, INK, logoOf, PREVIEW_ROBOT, Section, Signatures, Talk } from "../../frame.tsx";
import { Follow } from "./follow.tsx";
import type { LinkMoney } from "../../../../domains/financeiro/index.ts";
import { MoneySections } from "./money-sections.tsx";
import { MarketingChoice } from "./marketing-choice.tsx";
import { NoticesChoice } from "./notices-choice.tsx";
import { SendDocument, type SendWords } from "./send-document.tsx";
import {
  AnswerOrder,
  AnswerQuestion,
  TellAccount,
  type OrderWords,
  type QuestionWords,
  type TellWords,
} from "./tell-account.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: t("client.title"),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** What a thing the case asks is called on the client's page: the script's own name, or its kind. */
const needName = (need: LinkNeed) => need.name ?? t(`client.kind.${need.kind}` as CasosKey);

const CLIENT_CODES = ["too_many_files", "type_not_allowed", "too_large", "need_done", "link_closed"] as const;

function sendWords(): SendWords {
  return {
    send: t("client.need.send"),
    sendOther: t("client.need.send_other"),
    notHave: t("client.need.not_have"),
    sending: t("client.need.sending"),
    sent: t("client.need.sent"),
    failed: t("client.need.failed"),
    errors: Object.fromEntries(CLIENT_CODES.map((code) => [code, t(`client.error.${code}`)])),
  };
}

const ACCOUNT_CODES = ["too_many_accounts", "account_text_invalid", "link_closed"] as const;
const ORDER_CODES = ["note_required", "order_not_ready", "link_closed"] as const;
const FACTS_CODES = ["note_required", "facts_not_ready", "link_closed"] as const;

function tellWords(): TellWords {
  return {
    more: t("client.account.more"),
    label: t("client.account.label"),
    hint: t("client.account.hint"),
    send: t("client.account.send"),
    audio: t("client.account.audio"),
    sending: t("client.account.sending"),
    sent: t("client.account.sent"),
    audioSent: t("client.account.audio_sent"),
    short: t("client.account.short"),
    failed: t("client.need.failed"),
    errors: {
      ...Object.fromEntries(ACCOUNT_CODES.map((code) => [code, t(`client.error.${code}`)])),
      type_not_allowed: t("client.error.audio_type"),
      too_large: t("client.error.audio_large"),
    },
  };
}

function questionWords(): QuestionWords {
  return {
    send: t("client.question.send"),
    sending: t("client.account.sending"),
    failed: t("client.need.failed"),
    errors: {
      answer_invalid: t("client.error.answer_invalid"),
      question_answered: t("client.error.question_answered"),
      question_not_found: t("client.error.question_answered"),
      link_closed: t("client.error.link_closed"),
    },
  };
}

function orderWords(): OrderWords {
  return {
    right: t("client.order.right"),
    wrong: t("client.order.wrong"),
    wrongLabel: t("client.order.wrong_label"),
    wrongSend: t("client.order.wrong_send"),
    cancel: t("client.order.cancel"),
    failed: t("client.need.failed"),
    errors: Object.fromEntries(ORDER_CODES.map((code) => [code, t(`client.error.${code}`)])),
  };
}

function factsWords(): OrderWords {
  return {
    right: t("client.facts.right"),
    wrong: t("client.facts.wrong"),
    wrongLabel: t("client.facts.wrong_label"),
    wrongSend: t("client.facts.wrong_send"),
    cancel: t("client.facts.cancel"),
    failed: t("client.need.failed"),
    errors: Object.fromEntries(FACTS_CODES.map((code) => [code, t(`client.error.${code}`)])),
  };
}

/** The next hearing of the case and the latest movements, as the link reads them (api.link_view). */
interface LinkCourt {
  hearing?: {
    kind: "conciliacao" | "instrucao" | "una" | "outra";
    starts_at: string;
    zone: string;
    mode: "presencial" | "videoconferencia" | "hibrida";
    place: string | null;
    link: string | null;
  } | null;
  movements?: { at: string; title: string }[];
}

/** "segunda-feira, 22/12" and "14:00", in the hearing's own zone, with the zone said when it is not Brasília's. */
function hearingWhen(at: string, zone: string): string {
  const shown = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(LOCALE, { timeZone: zone, ...options }).format(new Date(at));
  const day = shown({ weekday: "long", day: "2-digit", month: "2-digit" });
  const time = shown({ hour: "2-digit", minute: "2-digit" });
  return zone === "America/Sao_Paulo"
    ? t("client.hearing.when_brasilia", { day, time })
    : t("client.hearing.when_zone", { day, time, city: (zone.split("/")[1] ?? zone).replace(/_/gu, " ") });
}

function Hearing({ hearing, accent }: { hearing: NonNullable<LinkCourt["hearing"]>; accent: string }) {
  const how =
    hearing.mode === "presencial"
      ? hearing.place
        ? t("client.hearing.presencial", { place: hearing.place })
        : t("client.hearing.presencial_no_place")
      : hearing.mode === "videoconferencia"
        ? hearing.link
          ? t("client.hearing.video")
          : t("client.hearing.video_no_link")
        : hearing.place
          ? t("client.hearing.hibrida_place", { place: hearing.place })
          : t("client.hearing.hibrida");
  return (
    <Section title={t("client.hearing.title")} accent={accent}>
      <span className="text-text-primary text-lg font-bold">{t(`client.hearing.kind.${hearing.kind}`)}</span>
      <p className="text-text-primary m-0 text-base">{hearingWhen(hearing.starts_at, hearing.zone)}</p>
      <p className="text-text-secondary-dark m-0 text-base">{how}</p>
      {hearing.mode !== "presencial" && hearing.link ? (
        <a
          href={hearing.link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-12 w-full items-center justify-center rounded-lg text-base font-bold text-white no-underline"
          style={{ backgroundColor: accent }}
        >
          {t("client.hearing.video_go")}
        </a>
      ) : null}
    </Section>
  );
}

function Done({ need }: { need: LinkNeed }) {
  const line =
    need.state === "accepted"
      ? t("client.need.accepted")
      : need.state === "not_have"
        ? t("client.need.not_have_said")
        : t("client.need.checking");
  return (
    <li className="flex items-start gap-3">
      <span
        aria-hidden
        className={`mt-1.5 size-2.5 shrink-0 rounded-full ${need.state === "accepted" ? "bg-success" : need.state === "not_have" ? "bg-grey-500" : "bg-primary"}`}
      />
      <span className="flex flex-col">
        <span className="text-text-primary text-base font-semibold">{needName(need)}</span>
        <span className="text-text-secondary-dark text-sm">{line}</span>
      </span>
    </li>
  );
}

export default async function ClientPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const asked = await headers();
  const robot = PREVIEW_ROBOT.test(asked.get("user-agent") ?? "");
  if (robot) return <Closed firm={null} logo={null} title={t("client.preview")} line="" />;

  // A visit is the page opened in the browser; the page reading itself again (after a sending, or while the firm's
  // check runs) is no new visit.
  const view = await readLinkView(token, asked.get("rsc") !== "1").catch(() => null);
  if (!view || view.state === "none") {
    return <Closed firm={null} logo={null} title={t("client.none_title")} line={t("client.none")} />;
  }
  const logo = await logoOf(view.firm);
  if (view.state !== "open") {
    const ended = view.state === "ended";
    return (
      <Closed
        firm={view.firm}
        logo={logo}
        title={ended ? t("client.ended_title") : t("client.expired_title")}
        line={ended ? t("client.ended") : t("client.expired")}
      >
        <Talk firm={view.firm} label={t("client.talk_new_link")} text={t("client.talk_new_link_text")} />
      </Closed>
    );
  }

  const accent = view.firm.color && drawsOnLight(view.firm.color) ? view.firm.color : INK;
  const kase = view.case;
  const closed = kase?.stage === "closed" || kase?.stage === "refused";
  const needs = closed ? [] : view.needs;
  const owed = needs.filter((need) => OWED.has(need.state));
  const done = needs.filter((need) => !OWED.has(need.state));
  const checking = needs.some((need) => need.state === "checking" || need.state === "to_decide");
  const essentialOwed = owed.some((need) => need.essential);
  const signatures = closed ? [] : view.signatures;
  const signing = signatures.some((s) => s.state === "open");
  const account = closed ? null : view.account;
  const accountAsked = account?.asked === true;
  const order = account?.order ?? null;
  const questions = accountAsked ? (account?.questions ?? []) : [];
  const toConfirm =
    accountAsked &&
    questions.length === 0 &&
    order?.state === "ready" &&
    order.answer === null &&
    order.chronology !== null;
  const organizing =
    accountAsked && ((account?.transcribing ?? 0) > 0 || order?.state === "ordering" || order?.state === "to_approve");
  const now = t(`client.now.${clientNow(view)}`);
  const court = view as typeof view & LinkCourt;
  const hearing = closed ? null : (court.hearing ?? null);
  const movements = court.movements ?? [];
  const inCourt = view.lawsuits.length > 0;
  const words = sendWords();
  return (
    <Frame firm={view.firm} logo={logo}>
      <h1 className="text-text-primary m-0 text-2xl font-extrabold">
        {view.person?.first_name ? t("client.hello", { name: view.person.first_name }) : t("client.title")}
      </h1>
      <Section title={t("client.now_title")}>
        {kase?.area ? (
          <span className="text-text-primary text-lg font-bold">{t("client.case_of_area", { area: kase.area })}</span>
        ) : null}
        <p className="text-text-primary-dark m-0 text-base leading-relaxed">{now}</p>
        {view.lawyer ? (
          <p className="text-text-secondary-dark m-0 text-sm">{t("client.lawyer", { name: view.lawyer })}</p>
        ) : null}
      </Section>
      {hearing ? <Hearing hearing={hearing} accent={accent} /> : null}
      {inCourt ? (
        <Section title={t("client.lawsuit.title")}>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {view.lawsuits.map((lawsuit) => (
              <li key={lawsuit.cnj} className="flex flex-col gap-0.5 text-sm">
                <span className="text-text-primary font-semibold">
                  {t("client.lawsuit.number", { number: formatCnj(lawsuit.cnj) ?? lawsuit.cnj })}
                </span>
                <span className="text-text-secondary-dark">
                  {[
                    lawsuit.court_name,
                    lawsuit.comarca ? t("client.lawsuit.comarca", { comarca: lawsuit.comarca }) : null,
                    lawsuit.unit,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {lawsuit.filed_on ? (
                  <span className="text-text-muted text-xs">
                    {t("client.lawsuit.filed", { day: day(lawsuit.filed_on) })}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          {movements.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <h3 className="text-text-secondary-dark m-0 text-sm font-bold">{t("client.movements.title")}</h3>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {movements.map((movement, index) => (
                  <li key={index} className="text-text-primary text-sm">
                    {t("client.movements.line", { day: day(movement.at), title: movement.title })}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="text-text-primary m-0 flex items-start gap-2 text-sm">
            <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
            {t("client.scam")}
          </p>
        </Section>
      ) : null}
      <Signatures signatures={signatures} accent={accent} />
      {questions[0] ? (
        <Section title={t("client.question.title")} accent={accent}>
          <AnswerQuestion
            key={questions[0].id}
            token={token}
            accent={accent}
            question={questions[0]}
            place={
              questions.length > 1 ? t("client.question.of", { left: questions.length }) : t("client.question.last")
            }
            words={questionWords()}
          />
        </Section>
      ) : null}
      {view.piece_facts ? (
        <Section title={t("client.facts.title")} accent={view.piece_facts.status === "ready" ? accent : undefined}>
          {view.piece_facts.status === "ready" ? (
            <>
              <p className="text-text-secondary-dark m-0 text-sm">{t("client.facts.hint")}</p>
              {view.piece_facts.body
                .split(/\n{2,}/u)
                .map((paragraph) => paragraph.trim())
                .filter(Boolean)
                .map((paragraph, index) => (
                  <p key={index} className="text-text-primary m-0 text-base">
                    {paragraph}
                  </p>
                ))}
              <AnswerOrder token={token} accent={accent} words={factsWords()} which="facts" />
            </>
          ) : (
            <p className="text-text-secondary-dark m-0 text-sm">
              {view.piece_facts.status === "confirmed" ? t("client.facts.confirmed") : t("client.facts.corrected")}
            </p>
          )}
        </Section>
      ) : null}
      {toConfirm && order?.chronology ? (
        <Section title={t("client.order.title")} accent={accent}>
          <p className="text-text-secondary-dark m-0 text-sm">{t("client.order.hint")}</p>
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {order.chronology
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean)
              .map((line, index) => (
                <li key={index} className="text-text-primary flex items-start gap-3 text-base">
                  <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full" style={{ backgroundColor: accent }} />
                  {line}
                </li>
              ))}
          </ol>
          <AnswerOrder token={token} accent={accent} words={orderWords()} />
        </Section>
      ) : null}
      {accountAsked ? (
        <Section
          title={(account?.sent ?? 0) === 0 ? t("client.account.title") : t("client.account.more_title")}
          accent={(account?.sent ?? 0) === 0 ? accent : undefined}
        >
          {(account?.sent ?? 0) > 0 ? (
            <p className="text-text-secondary-dark m-0 text-sm">
              {order?.answer === "confirmed" ? t("client.account.confirmed") : t("client.account.received")}
            </p>
          ) : null}
          <TellAccount token={token} accent={accent} words={tellWords()} folded={(account?.sent ?? 0) > 0} />
        </Section>
      ) : null}
      {owed.length > 0 ? (
        <Section title={t("client.docs_title")} accent={essentialOwed ? accent : undefined}>
          <ul className="m-0 flex list-none flex-col gap-5 p-0">
            {owed.map((need) => (
              <li key={need.id} className="flex flex-col gap-2">
                <span className="text-text-primary text-base font-bold">
                  {needName(need)}
                  {need.essential ? null : (
                    <span className="text-text-muted ml-2 text-sm font-semibold">{t("client.need.optional")}</span>
                  )}
                </span>
                {need.state === "refused" && need.reason ? (
                  <p className="text-text-primary m-0 flex items-start gap-2 text-sm">
                    <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
                    {t("client.need.refused", { reason: need.reason })}
                  </p>
                ) : null}
                <SendDocument
                  token={token}
                  need={need.id}
                  again={need.sent > 0}
                  optional={!need.essential}
                  accent={accent}
                  words={words}
                />
              </li>
            ))}
          </ul>
          <p className="text-text-muted m-0 text-sm">
            {t("client.need.hint")} {t("client.need.kept")}
          </p>
          {view.files_left <= 5 ? (
            <p className="text-text-primary m-0 text-sm">
              {view.files_left === 1 ? t("client.files_left_one") : t("client.files_left", { count: view.files_left })}
            </p>
          ) : null}
        </Section>
      ) : null}
      {done.length > 0 ? (
        <Section title={t("client.done_title")}>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {done.map((need) => (
              <Done key={need.id} need={need} />
            ))}
          </ul>
        </Section>
      ) : null}
      {view.notices?.phone || view.marketing ? (
        // The notices of the case and the firm's news in one card, each with its own choice (the review of
        // 2026-12-17, biblioteca-aprovacoes-links-26): saying no to the news never stops the notices.
        <Section title={t("client.messages.title")}>
          {view.notices?.phone ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-text-primary m-0 text-sm font-bold">{t("client.notices.title")}</h3>
              <p className="text-text-primary-dark m-0 text-base">
                {view.notices.stopped ? t("client.notices.stopped") : t("client.notices.on")}
              </p>
              <NoticesChoice
                token={token}
                stopped={view.notices.stopped}
                words={{
                  stop: t("client.notices.stop"),
                  resume: t("client.notices.resume"),
                  working: t("client.notices.working"),
                  failed: t("client.notices.failed"),
                  stopSaid: t("client.notices.stop_said"),
                  stopConfirm: t("client.notices.stop_confirm"),
                  keep: t("client.notices.keep"),
                }}
              />
            </div>
          ) : null}
          {view.marketing ? (
            <div className={`flex flex-col gap-2 ${view.notices?.phone ? "border-grey-100 border-t pt-3" : ""}`}>
              <h3 className="text-text-primary m-0 text-sm font-bold">{t("client.marketing.title")}</h3>
              <p className="text-text-primary-dark m-0 text-base">
                {view.marketing.off ? t("client.marketing.off") : t("client.marketing.on")}
              </p>
              <MarketingChoice
                token={token}
                off={view.marketing.off}
                words={{
                  stop: t("client.marketing.stop"),
                  resume: t("client.marketing.resume"),
                  working: t("client.notices.working"),
                  failed: t("client.notices.failed"),
                }}
              />
            </div>
          ) : null}
        </Section>
      ) : null}
      <MoneySections token={token} money={(view as { money?: LinkMoney | null }).money} accent={accent} />
      <Section title={t("client.doubts_title")}>
        <p className="text-text-primary-dark m-0 text-base">{t("client.doubts")}</p>
        <Talk firm={view.firm} label={t("client.talk")} />
      </Section>
      <p className="text-text-muted m-0 text-sm">{t("client.until", { day: day(view.expires_at) })}</p>
      {checking || signing || organizing ? <Follow /> : null}
    </Frame>
  );
}
