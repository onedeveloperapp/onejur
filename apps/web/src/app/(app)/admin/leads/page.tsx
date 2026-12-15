// Contatos do site, the operator's console of what visitors sent (parity SP-030, the part that stays with D5 and D13):
// the newest first, 50 a page, each with the message whole, whether someone answered, and the acts to mark it answered
// or delete it with the reason; and the spreadsheet of them.
import { EnvelopeSimpleIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { LOCALE } from "@onejur/content";
import { operatorRefusals, operatorWords as t } from "../../../../domains/operador/index.ts";
import { readSiteLeads } from "../../../../domains/site/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { LeadActs } from "./lead-acts.tsx";

export const metadata = { title: t("leads.title") };

const WHEN = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export default async function LeadsConsole({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const page = Math.max(1, Number.parseInt((await searchParams).pagina ?? "1", 10) || 1);
  const read = await readSiteLeads(claims, page).catch(() => null);
  const header = <PageHeader title={t("leads.title")} hint={t("leads.hint")} />;
  if (!read?.viewer.ok || !read.leads) {
    return (
      <>
        {header}
        <CardFailed what={t("leads.what")} />
      </>
    );
  }
  const leads = read.leads;
  const pages = Math.max(1, Math.ceil(leads.total / 50));
  const words = {
    answer: t("leads.answer"),
    unanswer: t("leads.unanswer"),
    remove: t("leads.remove"),
    reason: t("leads.reason"),
    confirm: t("leads.confirm"),
    back: t("leads.back"),
    working: t("leads.working"),
    failed: t("leads.failed"),
    errors: operatorRefusals(["not_operator", "reason_required", "lead_not_found", "invalid"]),
  };
  return (
    <>
      {header}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-text-secondary-dark text-sm">
          {t("leads.count", { total: leads.total, waiting: leads.waiting })}
        </p>
        {leads.total > 0 ? (
          <a className="text-primary text-sm font-semibold" href="/api/admin/leads" download>
            {t("leads.sheet")}
          </a>
        ) : null}
      </div>
      {leads.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<EnvelopeSimpleIcon size={32} aria-hidden />}
            title={t("leads.empty_title")}
            line={t("leads.empty_line")}
          />
        </Card>
      ) : (
        leads.items.map((lead) => (
          <Card key={lead.id}>
            <CardTitle
              icon={<EnvelopeSimpleIcon size={22} aria-hidden />}
              aside={
                <Chip tone={lead.state === "answered" ? "success" : "warning"}>{t(`leads.state.${lead.state}`)}</Chip>
              }
            >
              {lead.name}
            </CardTitle>
            <p className="text-text-secondary-dark text-sm">
              {[lead.email, WHEN.format(new Date(lead.created_at))].join(" · ")}
              {lead.answered_at
                ? ` · ${t("leads.answered_by", { name: lead.answered_by ?? "", when: WHEN.format(new Date(lead.answered_at)) })}`
                : ""}
            </p>
            <p className="text-text-primary text-sm whitespace-pre-line">{lead.message}</p>
            <LeadActs lead={lead.id} answered={lead.state === "answered"} words={words} />
          </Card>
        ))
      )}
      {pages > 1 ? (
        <nav className="flex gap-4 text-sm">
          {page > 1 ? <Link href={`/admin/leads?pagina=${page - 1}`}>{t("leads.previous")}</Link> : null}
          <span className="text-text-muted">{t("leads.page_of", { page, pages })}</span>
          {page < pages ? <Link href={`/admin/leads?pagina=${page + 1}`}>{t("leads.next")}</Link> : null}
        </nav>
      ) : null}
    </>
  );
}
