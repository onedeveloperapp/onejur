// The client's link (parity CA-063, CA-064; the review of 2026-12-17, caso-1, caso-13, caso-23): what the link is now,
// said here, with whether OneJur sends it on the firm's WhatsApp or why it cannot (the line of the case's top for this
// card, with its owner), and the acts on it in the island. With no WhatsApp connected, one line says what would let
// OneJur send it.
import { DotsThreeVerticalIcon, LinkSimpleIcon } from "@phosphor-icons/react/ssr";
import {
  casesDay as day,
  casesHas,
  casesRefusals,
  casesWords as t,
  type CaseTop,
} from "../../../../../domains/casos/index.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { StateLine, type StateTone } from "../../../../../ui/state-line.tsx";
import { LinkCard } from "./link-card.tsx";

const LINK_CODES = ["case_not_found", "case_ended", "author_missing", "link_not_found"] as const;

/** The lines of a case's state that say the client still owes documents, sent by their link. */
const CLIENT_OWES_DOCUMENTS: ReadonlySet<string> = new Set([
  "link_to_send",
  "link_ended",
  "link_not_opened",
  "client_documents",
  "client_dispensable",
]);

export function ClientLink({ top }: { top: CaseTop }) {
  const link = top.link;
  const closed = top.stage === "closed" || top.stage === "refused";
  const facts: string[] = [];
  if (link?.live) {
    facts.push(
      link.sent_at
        ? link.sent_how === "whatsapp"
          ? t("case.link.sent_whatsapp", { day: day(link.sent_at) })
          : t("case.link.sent", { day: day(link.sent_at) })
        : t("case.link.not_sent"),
    );
    facts.push(link.opened_at ? t("case.link.opened", { day: day(link.opened_at) }) : t("case.link.not_opened"));
    if (link.opens > 1 && link.last_at) facts.push(t("case.link.opens", { count: link.opens, day: day(link.last_at) }));
    facts.push(t("case.link.until", { day: day(link.expires_at) }));
  } else if (link?.ended_at && link.end_reason !== "renewed") {
    facts.push(t("case.link.ended", { day: day(link.ended_at) }));
  } else if (link && !link.ended_at) {
    facts.push(t("case.link.expired", { day: day(link.expires_at) }));
  }
  // What the top says of this card: OneJur sending it, or waiting for the client to write, or why the firm sends it.
  const line = top.state?.lines.find((l) => l.card === "link" && l.kind !== "will") ?? null;
  const lineKey = line ? `line.${line.code}` : null;
  const byOne = line?.owner === "platform";
  const tone: StateTone = line?.kind === "doing" ? "doing" : byOne ? "waiting" : "attention";
  const author = top.people.find((p) => p.role === "author");
  // While the client still owes documents, who already has them sends them on the documents card (the user,
  // 2026-12-17): the client need not be asked for what is on the firm's desk.
  const clientOwesPapers = (top.state?.lines ?? []).some((l) => CLIENT_OWES_DOCUMENTS.has(l.code));
  return (
    <Card id="link">
      <CardTitle icon={<LinkSimpleIcon size={22} aria-hidden />} hint={t("case.link.hint")}>
        {t("case.link.title")}
      </CardTitle>
      {closed ? (
        <p className="text-text-secondary-dark text-sm">{t("error.case_ended")}</p>
      ) : (
        <>
          {line && lineKey && casesHas(lineKey) ? <StateLine tone={tone} doing={t(lineKey)} /> : null}
          <LinkCard
            caseId={top.id}
            live={link?.live === true}
            byOne={byOne}
            phone={link?.phone ?? null}
            facts={facts}
            menuIcon={<DotsThreeVerticalIcon size={20} aria-hidden />}
            words={{
              none: t("case.link.none"),
              make: t("case.link.make"),
              making: t("case.link.making"),
              made: t("case.link.made"),
              address: t("case.link.address"),
              copy: t("case.link.copy"),
              copied: t("case.link.copied"),
              copyFailed: t("case.link.copy_failed"),
              whatsapp: t("case.link.whatsapp"),
              whatsappAsk: t("case.link.whatsapp_ask"),
              whatsappSent: t("case.link.whatsapp_sent"),
              message: t("case.link.message", {
                name: author?.name.split(" ")[0] ?? "",
                firm: top.firm,
                url: "{url}",
              }),
              ourselves: t("case.link.ourselves"),
              ourselvesTitle: t("case.link.ourselves_title"),
              ourselvesLine: t("case.link.ourselves_line"),
              renew: t("case.link.renew"),
              renewTitle: t("case.link.renew_title"),
              renewHint: t("case.link.renew_hint"),
              end: t("case.link.end"),
              endTitle: t("case.link.end_title"),
              endLine: t("case.link.end_line"),
              menu: t("case.link.menu"),
              back: t("case.link.back"),
              working: t("case.link.working"),
              errors: casesRefusals(LINK_CODES),
              failed: t("error.failed"),
            }}
          />
          {top.whatsapp_on ? null : <p className="text-text-muted text-xs">{t("case.link.later")}</p>}
          {clientOwesPapers ? (
            <a
              href="#documentos"
              className="text-primary-dark self-start text-sm font-semibold underline underline-offset-4"
            >
              {t("case.link.send_ourselves")}
            </a>
          ) : null}
        </>
      )}
    </Card>
  );
}
