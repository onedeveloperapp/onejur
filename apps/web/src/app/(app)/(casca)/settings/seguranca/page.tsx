// Segurança (parity ID-040): the devices of the second factor and the recent activity (app/_conta/security.tsx).
import { identityWords as t } from "../../../../../domains/identidade/index.ts";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { pageAsked, SecurityCards } from "../../../../_conta/security.tsx";

export const metadata = { title: t("settings.security") };

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const page = pageAsked((await searchParams).pagina);
  return (
    <>
      <PageHeader title={t("settings.security")} hint={t("security.hint")} />
      <SecurityCards page={page} base="/settings/seguranca" />
    </>
  );
}
