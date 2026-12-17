// The page only to sign (parity CA-072; docs/PLANO.md 4.6): the client's own link, showing only what they sign, with
// the button to their address at the provider, as the address OneJur says in the conversation opens. The same token
// as the client's page, read in the same one read, and the rest of the case one link away, at the foot and when
// nothing is left to sign; a link that ended or expired says so and opens the firm's WhatsApp to ask for a new one.
// While a signature is open the page reads itself again, and at once when the client comes back from the provider. A
// messenger's preview robot gets nothing of the case.
import type { Metadata } from "next";
import { drawsOnLight } from "@onejur/documents/brand";
import Link from "next/link";
import { headers } from "next/headers";
import { casesWords as t, readLinkView } from "../../../../domains/casos/index.ts";
import { Follow } from "../../c/[token]/follow.tsx";
import { Closed, Frame, INK, logoOf, PREVIEW_ROBOT, Section, Signatures, Talk } from "../../frame.tsx";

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
      >
        <Talk firm={view.firm} label={t("client.talk_new_link")} text={t("client.talk_new_link_text")} />
      </Closed>
    );
  }
  const accent = view.firm.color && drawsOnLight(view.firm.color) ? view.firm.color : INK;
  const closed = view.case?.stage === "closed" || view.case?.stage === "refused";
  const signatures = closed ? [] : view.signatures;
  const signing = signatures.some((s) => s.state === "open");
  const signedAll = signatures.length > 0 && !signing;
  const caseLink = (
    <Link
      href={`/c/${token}`}
      className="border-grey-200 text-text-primary inline-flex h-12 w-full items-center justify-center rounded-lg border px-5 text-base font-bold no-underline"
    >
      {t("client.see_case")}
    </Link>
  );
  return (
    <Frame firm={view.firm} logo={logo}>
      <h1 className="text-text-primary m-0 text-2xl font-extrabold">
        {view.person?.first_name ? t("client.hello", { name: view.person.first_name }) : t("client.sign_title")}
      </h1>
      {signatures.length > 0 ? <Signatures signatures={signatures} accent={accent} /> : null}
      {signatures.length === 0 || signedAll ? (
        <Section>
          <p className="text-text-primary-dark m-0 text-base">
            {signedAll ? t("client.sign.all_done") : t("client.sign.none")}
          </p>
          {caseLink}
        </Section>
      ) : (
        caseLink
      )}
      {signing ? <Follow /> : null}
    </Frame>
  );
}
