// The frame of the client's pages by token (parity CA-063, CA-072): the firm's brand alone, never OneJur's name; the
// head with the firm's logo and name (no head at all when no firm is known, never an empty band), the sections, the
// button to talk to the firm on its WhatsApp, the page of a link that opens nothing or no more, and what the client
// signs.
import type { ReactNode } from "react";
import { casesDay as day, casesWords as t, type LinkFirm, type LinkSignature } from "../../domains/casos/index.ts";
import { objectStore } from "../../infra/storage.ts";

/** The robots that draw a link's preview in a messenger: they get nothing of the case. */
export const PREVIEW_ROBOT =
  /facebookexternalhit|facebookcatalog|WhatsApp|TelegramBot|Twitterbot|Slackbot|Discordbot|LinkedInBot|SkypeUriPreview|Applebot|Googlebot|bingbot|redditbot|Pinterest|vkShare|Embedly|Iframely/iu;
/** Long enough to draw the page, short enough not to be passed on. */
const LOGO_SECONDS = 600;
export const INK = "#1a1a1f";

export async function logoOf(firm: LinkFirm): Promise<string | null> {
  if (!firm.logo) return null;
  const signed = await objectStore(firm.logo.bucket)
    .signDownload(firm.logo.path, LOGO_SECONDS, "logo.png")
    .catch(() => null);
  return signed?.ok ? signed.url : null;
}

/** The firm as the link reads it, with its one WhatsApp number when it has one connected. */
type TalkFirm = LinkFirm & { whatsapp?: string | null };

/** The address that opens a conversation with the firm's WhatsApp, with a text ready when there is one. */
export function talkHref(firm: LinkFirm | null, text?: string): string | null {
  const phone = (firm as TalkFirm | null)?.whatsapp;
  if (!phone || !/^[0-9]{8,15}$/u.test(phone)) return null;
  return `https://wa.me/${phone}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

/** The button to talk to the firm on its WhatsApp; nothing when the firm has no number connected. */
export function Talk({ firm, label, text }: { firm: LinkFirm | null; label: string; text?: string }) {
  const href = talkHref(firm, text);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="border-grey-200 text-text-primary inline-flex h-12 w-full items-center justify-center rounded-lg border px-5 text-base font-bold no-underline"
    >
      {label}
    </a>
  );
}

function Head({ firm, logo }: { firm: LinkFirm | null; logo: string | null }) {
  if (!firm) return null;
  return (
    <header className="bg-background-paper border-grey-100 border-b px-5 py-4">
      <div className="mx-auto flex max-w-md flex-col items-start gap-2">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- a signed address of a few minutes, never optimized
          <img
            src={logo}
            alt={t("client.logo_alt", { firm: firm.name })}
            className="max-h-12 max-w-48 object-contain"
          />
        ) : null}
        <span className="text-text-primary text-base font-bold">{firm.name}</span>
      </div>
    </header>
  );
}

export function Section({ title, children, accent }: { title?: string; children: ReactNode; accent?: string }) {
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

export function Frame({ firm, logo, children }: { firm: LinkFirm | null; logo: string | null; children: ReactNode }) {
  return (
    <>
      <Head firm={firm} logo={logo} />
      <main className="mx-auto flex max-w-md flex-col gap-3 px-4 py-5">{children}</main>
    </>
  );
}

export function Closed({
  firm,
  logo,
  title,
  line,
  children,
}: {
  firm: LinkFirm | null;
  logo: string | null;
  title: string;
  line: string;
  /** What the person can do next, under the line. */
  children?: ReactNode;
}) {
  return (
    <Frame firm={firm} logo={logo}>
      <h1 className="text-text-primary m-0 text-xl font-extrabold">{title}</h1>
      {line ? <p className="text-text-secondary-dark m-0 text-base">{line}</p> : null}
      {children}
    </Frame>
  );
}

/** What the client signs (parity CA-072): each with the button to their own address at the provider, or signed. */
export function Signatures({ signatures, accent }: { signatures: LinkSignature[]; accent: string }) {
  if (signatures.length === 0) return null;
  const open = signatures.some((s) => s.state === "open");
  return (
    <Section title={open ? t("client.sign_title") : t("client.sign_done_title")} accent={open ? accent : undefined}>
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {signatures.map((s) => (
          <li key={s.id} className="flex flex-col gap-2">
            <span className="text-text-primary text-base font-bold">{t(`client.sign.kind.${s.kind}`)}</span>
            {s.state === "open" && s.url ? (
              <a
                href={s.url}
                className="inline-flex h-12 w-full items-center justify-center rounded-lg text-base font-bold text-white no-underline"
                style={{ backgroundColor: accent }}
              >
                {t("client.sign.go")}
              </a>
            ) : (
              <span className="text-text-secondary-dark flex items-center gap-2 text-sm">
                <span aria-hidden className="bg-success size-2.5 shrink-0 rounded-full" />
                {t("client.sign.signed", { day: s.signed_at ? day(s.signed_at) : "" })}
              </span>
            )}
          </li>
        ))}
      </ul>
      {open ? <p className="text-text-muted m-0 text-sm">{t("client.sign.how")}</p> : null}
    </Section>
  );
}
