// Site, the operator's console of the public site (parity SP-012, SP-013, SP-031): the company that runs OneJur, shown in
// the footer (hidden while empty; D9), and the site's main action (D5: the contact until firms can sign up alone). The
// support channels are in Configurações; the articles in Artigos; the contacts in Contatos do site.
import { GlobeIcon } from "@phosphor-icons/react/ssr";
import { operatorRefusals, operatorWords as t } from "../../../../domains/operador/index.ts";
import { readSiteSettings } from "../../../../domains/site/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { SiteForm } from "./site-form.tsx";

export const metadata = { title: t("site.title") };

export default async function SiteConsole() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readSiteSettings(claims).catch(() => null);
  const header = <PageHeader title={t("site.title")} hint={t("site.hint")} />;
  if (!read?.viewer.ok || !read.settings) {
    return (
      <>
        {header}
        <CardFailed what={t("site.what")} />
      </>
    );
  }
  const company = read.settings.company;
  return (
    <>
      {header}
      <Card>
        <CardTitle icon={<GlobeIcon size={22} aria-hidden />}>{t("site.company_title")}</CardTitle>
        <p className="text-text-secondary-dark text-sm">{t("site.company_lead")}</p>
        <SiteForm
          value={{
            name: company.name ?? "",
            cnpj: company.cnpj ?? "",
            city: company.city ?? "",
            stage: read.settings.stage,
          }}
          words={{
            name: t("site.name"),
            cnpj: t("site.cnpj"),
            city: t("site.city"),
            stage: t("site.stage"),
            stages: { contact: t("site.stage_contact"), signup: t("site.stage_signup") },
            save: t("site.save"),
            saved: t("site.saved"),
            working: t("site.working"),
            failed: t("site.failed"),
            errors: operatorRefusals(["not_operator", "site_invalid", "cnpj_invalid", "invalid"]),
          }}
        />
      </Card>
    </>
  );
}
