// The client's page by token (parity CA-063, CA-066, CA-067; docs/PLANO.md 4.3: one read, the token resolved once):
// in the firm's brand alone, never OneJur's name. The client sees their case, with whom it is now, and what comes; a
// link that ended or expired says so and asks for a new one; one that opens nothing says to check the address. A
// messenger's preview robot gets a page with nothing of the case and its visit is not counted.
import type { Metadata } from "next";
import { drawsOnLight } from "@onejur/documents/brand";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { casesDay as day, casesWords as t, readLinkView, type LinkFirm } from "../../../../domains/casos/index.ts";
import { objectStore } from "../../../../infra/storage.ts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: t("client.title"),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** The robots that draw a link's preview in a messenger: they get nothing of the case. */
const PREVIEW_ROBOT =
  /facebookexternalhit|facebookcatalog|WhatsApp|TelegramBot|Twitterbot|Slackbot|Discordbot|LinkedInBot|SkypeUriPreview|Applebot|Googlebot|bingbot|redditbot|Pinterest|vkShare|Embedly|Iframely/iu;
/** Long enough to draw the page, short enough not to be passed on. */
const LOGO_SECONDS = 600;
const INK = "#1a1a1f";

async function logoOf(firm: LinkFirm): Promise<string | null> {
  if (!firm.logo) return null;
  const signed = await objectStore(firm.logo.bucket)
    .signDownload(firm.logo.path, LOGO_SECONDS, "logo.png")
    .catch(() => null);
  return signed?.ok ? signed.url : null;
}

function Head({ firm, logo }: { firm: LinkFirm | null; logo: string | null }) {
  return (
    <header className="bg-background-paper border-grey-100 border-b px-5 py-4">
      <div className="mx-auto flex max-w-md flex-col items-start gap-2">
        {logo && firm ? (
          // eslint-disable-next-line @next/next/no-img-element -- a signed address of a few minutes, never optimized
          <img
            src={logo}
            alt={t("client.logo_alt", { firm: firm.name })}
            className="max-h-12 max-w-48 object-contain"
          />
        ) : null}
        {firm ? <span className="text-text-primary text-base font-bold">{firm.name}</span> : null}
      </div>
    </header>
  );
}

function Section({ title, children, accent }: { title?: string; children: ReactNode; accent?: string }) {
  return (
    <section
      className="bg-background-paper border-grey-100 flex flex-col gap-2 rounded-xl border p-4"
      style={accent ? { borderColor: accent, borderWidth: 2 } : undefined}
    >
      {title ? <h2 className="text-text-secondary-dark m-0 text-sm font-bold">{title}</h2> : null}
      {children}
    </section>
  );
}

function Frame({ firm, logo, children }: { firm: LinkFirm | null; logo: string | null; children: ReactNode }) {
  return (
    <>
      <Head firm={firm} logo={logo} />
      <main className="mx-auto flex max-w-md flex-col gap-3 px-4 py-5">{children}</main>
    </>
  );
}

function Closed({
  firm,
  logo,
  title,
  line,
}: {
  firm: LinkFirm | null;
  logo: string | null;
  title: string;
  line: string;
}) {
  return (
    <Frame firm={firm} logo={logo}>
      <h1 className="text-text-primary m-0 text-xl font-extrabold">{title}</h1>
      <p className="text-text-secondary-dark m-0 text-base">{line}</p>
    </Frame>
  );
}

export default async function ClientPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const robot = PREVIEW_ROBOT.test((await headers()).get("user-agent") ?? "");
  if (robot) return <Closed firm={null} logo={null} title={t("client.preview")} line="" />;

  const view = await readLinkView(token, true).catch(() => null);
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
  const kase = view.case;
  const closed = kase?.stage === "closed" || kase?.stage === "refused";
  const now = closed
    ? t("client.now.closed")
    : kase?.holder === "client"
      ? t("client.now.client")
      : t("client.now.firm");
  return (
    <Frame firm={view.firm} logo={logo}>
      <h1 className="text-text-primary m-0 text-2xl font-extrabold">
        {view.person?.first_name ? t("client.hello", { name: view.person.first_name }) : t("client.title")}
      </h1>
      <Section title={t("client.now_title")} accent={kase?.holder === "client" && !closed ? accent : undefined}>
        {kase ? (
          <span className="text-text-primary text-lg font-bold">
            {kase.area
              ? t("client.case_area", { number: kase.number, area: kase.area })
              : t("client.case", { number: kase.number })}
          </span>
        ) : null}
        <p className="text-text-primary-dark m-0 text-base leading-relaxed">{now}</p>
      </Section>
      <Section title={t("client.doubts_title")}>
        <p className="text-text-primary-dark m-0 text-base">{t("client.doubts")}</p>
      </Section>
      <p className="text-text-muted m-0 text-sm">{t("client.until", { day: day(view.expires_at) })}</p>
    </Frame>
  );
}
