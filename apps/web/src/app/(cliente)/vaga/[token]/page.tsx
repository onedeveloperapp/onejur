// A vacancy's public page (parity TR-068; docs/PLANO.md 4.3: one read, the token resolved once; 4.6: under the root
// layout of the pages by token): with no account, in the firm's name, colour and logo, never the platform's; no
// tracker, no referrer, out of the search engines and of the sitemap. The vacancy's title, what the person does and
// the bond it offers, then the candidacy: name, e-mail, WhatsApp and the résumé, and the talent bank's agreement,
// unticked. A link that opens nothing, or a vacancy closed, says so; a messenger's preview robot gets nothing of it.
import type { Metadata } from "next";
import { drawsOnLight } from "@onejur/documents/brand";
import { headers } from "next/headers";
import { vacancyBondWord, readVacancyPage, t, vacancyPageWords } from "../../../../domains/equipe/index.ts";
import { Closed, Frame, INK, logoOf, PREVIEW_ROBOT, Section } from "../../frame.tsx";
import { ApplyForm } from "./apply-form.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: t("vagas.page.preview"),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function VacancyPublicPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const asked = await headers();
  if (PREVIEW_ROBOT.test(asked.get("user-agent") ?? "")) {
    return <Closed firm={null} logo={null} title={t("vagas.page.preview")} line="" />;
  }
  // A read that fails is said by the page's own boundary (error.tsx), never as a link that opens nothing.
  const view = await readVacancyPage(token);
  if (view.state === "none" || !view.firm) {
    return <Closed firm={null} logo={null} title={t("vagas.page.none_title")} line={t("vagas.page.none")} />;
  }
  const firm = view.firm;
  const logo = await logoOf(firm);
  if (view.state === "closed" || !view.vacancy) {
    return <Closed firm={firm} logo={logo} title={t("vagas.page.closed_title")} line={t("vagas.page.closed")} />;
  }
  const vacancy = view.vacancy;
  const accent = firm.color && drawsOnLight(firm.color) ? firm.color : INK;
  return (
    <Frame firm={firm} logo={logo}>
      <div className="flex flex-col gap-1">
        <span className="text-text-muted text-sm">{t("vagas.page.at", { firm: firm.name })}</span>
        <h1 className="text-text-primary m-0 text-2xl font-extrabold break-words">{vacancy.title}</h1>
        {vacancy.bond ? (
          <span className="text-text-secondary-dark text-sm">
            {t("vagas.page.bond", { bond: vacancyBondWord(vacancy.bond) })}
          </span>
        ) : null}
      </div>
      {vacancy.about ? (
        <p className="text-text-secondary-dark m-0 text-base whitespace-pre-line">{vacancy.about}</p>
      ) : null}
      <Section accent={accent}>
        <ApplyForm token={token} accent={accent} words={vacancyPageWords(firm.name)} />
      </Section>
    </Frame>
  );
}
