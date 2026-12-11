// The client's page by token (parity CA-063, CA-066, CA-067; docs/PLANO.md 4.3: one read, the token resolved once):
// in the firm's brand alone, never OneJur's name. The client sees their case, with whom it is now, and what comes; a
// link that ended or expired says so and asks for a new one; one that opens nothing says to check the address. A
// messenger's preview robot gets a page with nothing of the case and its visit is not counted.
import type { Metadata } from "next";
import { drawsOnLight } from "@onejur/documents/brand";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import {
  casesDay as day,
  casesWords as t,
  readLinkView,
  type CasosKey,
  type LinkFirm,
  type LinkNeed,
} from "../../../../domains/casos/index.ts";
import { objectStore } from "../../../../infra/storage.ts";
import { Follow } from "./follow.tsx";
import { SendDocument, type SendWords } from "./send-document.tsx";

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

/** What a thing the case asks is called on the client's page: the script's own name, or its kind. */
const needName = (need: LinkNeed) => need.name ?? t(`client.kind.${need.kind}` as CasosKey);

/** What the client owes now: never sent, refused, or still on its way. */
const OWED = new Set<LinkNeed["state"]>(["owed", "refused", "sending"]);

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
      />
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
  const now = closed
    ? t("client.now.closed")
    : owed.length > 0
      ? t("client.now.documents")
      : checking
        ? t("client.now.checking")
        : needs.length > 0
          ? t("client.now.done")
          : t("client.now.firm");
  const words = sendWords();
  return (
    <Frame firm={view.firm} logo={logo}>
      <h1 className="text-text-primary m-0 text-2xl font-extrabold">
        {view.person?.first_name ? t("client.hello", { name: view.person.first_name }) : t("client.title")}
      </h1>
      <Section title={t("client.now_title")}>
        {kase ? (
          <span className="text-text-primary text-lg font-bold">
            {kase.area
              ? t("client.case_area", { number: kase.number, area: kase.area })
              : t("client.case", { number: kase.number })}
          </span>
        ) : null}
        <p className="text-text-primary-dark m-0 text-base leading-relaxed">{now}</p>
      </Section>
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
      <Section title={t("client.doubts_title")}>
        <p className="text-text-primary-dark m-0 text-base">{t("client.doubts")}</p>
      </Section>
      <p className="text-text-muted m-0 text-sm">{t("client.until", { day: day(view.expires_at) })}</p>
      {checking ? <Follow /> : null}
    </Frame>
  );
}
