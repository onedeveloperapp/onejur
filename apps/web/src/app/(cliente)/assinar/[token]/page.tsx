// The page only to sign (parity CA-072; docs/PLANO.md 4.6): the client's own link, showing only what they sign, with
// the button to their address at the provider, as the address OneJur says in the conversation opens. The same token
// as the client's page, read in the same one read; a link that ended or expired says so. A messenger's preview robot
// gets nothing of the case.
import type { Metadata } from "next";
import { drawsOnLight } from "@onejur/documents/brand";
import { headers } from "next/headers";
import { casesWords as t, readLinkView } from "../../../../domains/casos/index.ts";
import { Follow } from "../../c/[token]/follow.tsx";
import { Closed, Frame, INK, logoOf, PREVIEW_ROBOT, Section, Signatures } from "../../frame.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: t("client.sign_title"),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function SignPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const asked = await headers();
  if (PREVIEW_ROBOT.test(asked.get("user-agent") ?? "")) {
    return <Closed firm={null} logo={null} title={t("client.sign_title")} line="" />;
  }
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
      />
    );
  }
  const accent = view.firm.color && drawsOnLight(view.firm.color) ? view.firm.color : INK;
  const closed = view.case?.stage === "closed" || view.case?.stage === "refused";
  const signatures = closed ? [] : view.signatures;
  const signing = signatures.some((s) => s.state === "open");
  return (
    <Frame firm={view.firm} logo={logo}>
      <h1 className="text-text-primary m-0 text-2xl font-extrabold">
        {view.person?.first_name ? t("client.hello", { name: view.person.first_name }) : t("client.sign_title")}
      </h1>
      {signatures.length > 0 ? (
        <Signatures signatures={signatures} accent={accent} />
      ) : (
        <Section>
          <p className="text-text-primary-dark m-0 text-base">{t("client.sign.none")}</p>
        </Section>
      )}
      {signing ? <Follow /> : null}
    </Frame>
  );
}
