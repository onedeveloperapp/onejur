// The process notices of a case to its clients (parity AT-058; D55, 2026-12-12). The database says which are due and
// may go now (worker.client_notice_target); their words come from the catalog, filled from the case's record and
// never written by the AI, in the firm's name, never OneJur's; the database checks each one again and writes it to the
// outbox (worker.client_notice_write).
import type { Handler } from "../../../infra/worker/types.ts";
import { has, t, type AtendimentoKey } from "../views/words.ts";

interface NoticeItem {
  kind: string;
  occurrence: string;
  person_id: string;
  first_name: string;
  params: Record<string, unknown>;
}

interface NoticeTarget {
  org_id: string;
  firm: string;
  items: NoticeItem[];
  later: string | null;
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** What a document is called to the client: its own name in the case, or the words of its kind. */
function documentName(params: Record<string, unknown>): string {
  const name = text(params.document);
  if (name) return t("notice.document.named", { name });
  const key = `notice.document.${text(params.document_kind)}`;
  return has(key) ? t(key) : t("notice.document.other");
}

/** What comes after every document is in, by the case's stage. */
function nextStep(stage: string): string {
  const key = `notice.next.${stage}`;
  return has(key) ? t(key as AtendimentoKey) : t("notice.next.other");
}

/** The words of one notice, its footer with SAIR included; null for a kind the catalog does not know. */
export function noticeBody(firm: string, item: NoticeItem): string | null {
  const name = item.first_name || t("notice.no_name");
  // The thanks after the client confirmed their money (MK-034) is no notice of the case: it opens with its own words,
  // the firm's, and says that nothing is offered for a referral.
  if (item.kind === "notice.referral_ask")
    return `${t("notice.referral_ask", { name, firm })}\n\n${t("notice.footer")}`;
  const head = t("notice.head", { name, firm });
  let body: string;
  switch (item.kind) {
    case "notice.document_refused":
      body = t("notice.document_refused", {
        document: documentName(item.params),
        reason: text(item.params.reason).replace(/[.\s]+$/u, ""),
      });
      break;
    case "notice.document_again":
      body = t("notice.document_again", { document: documentName(item.params) });
      break;
    case "notice.case_received":
      body = `${t("notice.case_received")} ${nextStep(text(item.params.stage))}`;
      break;
    case "notice.case_questions":
      body = Number(item.params.count) === 1 ? t("notice.case_questions_one") : t("notice.case_questions");
      break;
    case "notice.piece_facts":
      body = t("notice.piece_facts");
      break;
    case "notice.piece_facts_again":
      body = t("notice.piece_facts_again");
      break;
    case "notice.hearing":
    case "notice.hearing_soon": {
      const kindKey = `notice.hearing_kind.${text(item.params.kind)}`;
      const kind = has(kindKey) ? t(kindKey as AtendimentoKey) : "";
      const video = text(item.params.mode) !== "presencial";
      const where = video
        ? text(item.params.link)
          ? t("notice.hearing_where.video", { link: text(item.params.link) })
          : t("notice.hearing_where.video_unknown")
        : text(item.params.place)
          ? t("notice.hearing_where.presencial", { place: text(item.params.place) })
          : t("notice.hearing_where.presencial_unknown");
      body = t(item.kind as AtendimentoKey, {
        kind,
        day: text(item.params.day),
        time: text(item.params.time),
        where,
      }).replace(/\s{2,}/gu, " ");
      break;
    }
    case "notice.filed":
      body = t("notice.filed", { court: text(item.params.court), number: text(item.params.number) });
      break;
    // A POP's step "avisar o cliente" (TR-A04): the firm's own words of the step, never OneJur's.
    case "notice.pop_step":
      body = text(item.params.text).trim();
      if (body === "") return null;
      break;
    case "notice.hearing_outcome": {
      const result = text(item.params.result);
      const key =
        result === "acordo" && !text(item.params.due)
          ? "notice.hearing_outcome.acordo_no_day"
          : `notice.hearing_outcome.${result}`;
      body = has(key) ? t(key as AtendimentoKey, { due: text(item.params.due) }) : t("notice.hearing_outcome.outro");
      break;
    }
    default:
      return null;
  }
  return `${head} ${body}\n\n${t("notice.footer")}`;
}

export const clientNotice: Handler = async (ctx) => {
  const [row] = await ctx.sql<
    { t: NoticeTarget | null }[]
  >`select worker.client_notice_target(${ctx.job.key}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const items = target.items.flatMap((item) => {
    const body = noticeBody(target.firm, item);
    return body ? [{ kind: item.kind, occurrence: item.occurrence, person_id: item.person_id, body }] : [];
  });
  return async (tx) => {
    const [done] = await tx<{ n: number }[]>`
      select worker.client_notice_write(${ctx.job.key}::uuid, ${tx.json(items as never)}::jsonb,
                                        ${target.later}::timestamptz) as n`;
    ctx.log("client_notices_written", { written: done?.n ?? 0, later: target.later !== null });
  };
};
