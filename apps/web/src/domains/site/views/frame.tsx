// The site's header and footer (parity SP-011, SP-012): the links of the help and the blog only once each has a
// published article (D13); "Falar com a equipe" as the main action until there is a price (D5), "Entrar" always
// reachable; the footer's company line hidden while the operator has not written it (D9). Server components; the bar's
// scroll and the phone's menu are the one island.
import { formatCnpj } from "@onejur/fields";
import { ChatCircleTextIcon, EnvelopeSimpleIcon, LifebuoyIcon, WhatsappLogoIcon } from "@phosphor-icons/react/ssr";
import { BRAND } from "@onejur/content";
import Link from "next/link";
import { Logo } from "../../../ui/logo.tsx";
import type { SiteFrame } from "../queries.ts";
import { HeaderBar, type BarLink } from "./header-bar.tsx";
import { Container } from "./layout.tsx";
import { t } from "./words.ts";

/** The main action of the site by its stage: the contact until the firms can sign up alone (D5). */
export function primaryAction(frame: SiteFrame): BarLink {
  return frame.stage === "signup"
    ? { href: "/cadastro", label: t("cta.signup") }
    : { href: "/contato", label: t("cta.contact") };
}

function siteLinks(frame: SiteFrame): BarLink[] {
  return [
    { href: "/contato", label: t("nav.contact") },
    ...(frame.help ? [{ href: "/ajuda", label: t("nav.help") }] : []),
    ...(frame.blog ? [{ href: "/blog", label: t("nav.blog") }] : []),
  ];
}

export function SiteHeader({ frame }: { frame: SiteFrame }) {
  return (
    <HeaderBar
      logo={<Logo />}
      logoDeep={<Logo tone="contrast" />}
      links={siteLinks(frame)}
      signIn={{ href: "/entrar", label: t("nav.sign_in") }}
      primary={primaryAction(frame)}
      words={{ home: t("nav.home"), open: t("nav.open_menu"), close: t("nav.close_menu"), nav: t("nav.main") }}
    />
  );
}

export function SiteFooter({ frame }: { frame: SiteFrame }) {
  const company = frame.company;
  const companyLine = [
    company.name?.trim() || null,
    company.cnpj?.trim() ? t("footer.cnpj", { cnpj: formatCnpj(company.cnpj) }) : null,
    company.city?.trim() || null,
  ].filter(Boolean);
  const column = (title: string, links: readonly BarLink[]) => (
    <div className="flex flex-col gap-3">
      <h2 className="text-text-primary text-sm font-bold">{title}</h2>
      <ul className="flex flex-col gap-2">
        {links.map((item) => (
          <li key={item.href}>
            <Link className="text-text-secondary-dark hover:text-text-primary text-sm no-underline" href={item.href}>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
  const product = [
    ...(frame.help ? [{ href: "/ajuda", label: t("nav.help") }] : []),
    ...(frame.blog ? [{ href: "/blog", label: t("nav.blog") }] : []),
  ];
  return (
    <footer className="border-grey-100 bg-background-paper mt-auto border-t">
      <Container className="grid gap-10 py-12 md:grid-cols-[2fr_1fr_1fr_1fr]">
        <div className="flex flex-col gap-3">
          <Logo />
          <p className="text-text-secondary-dark max-w-xs text-sm">{BRAND.tagline}</p>
        </div>
        {product.length > 0 ? column(t("footer.product"), product) : <span />}
        {column(t("footer.account"), [primaryAction(frame), { href: "/entrar", label: t("nav.sign_in") }])}
        {column(t("footer.company"), [
          { href: "/contato", label: t("nav.contact") },
          { href: "/legal/termos", label: t("footer.terms") },
          { href: "/legal/privacidade", label: t("footer.privacy") },
          { href: "/legal/cookies", label: t("footer.cookies") },
        ])}
      </Container>
      <div className="bg-background-deep text-text-contrast/80">
        <Container className="flex flex-col gap-1 py-5 text-xs md:flex-row md:justify-between">
          <span>{t("footer.rights", { year: new Date().getFullYear() })}</span>
          {companyLine.length > 0 ? <span>{companyLine.join(" · ")}</span> : null}
        </Container>
      </div>
    </footer>
  );
}

/**
 * Where OneJur's own support answers (parity SP-014): a round button in the corner of every page of the site, opened
 * with no script (a `details`), listing the WhatsApp, the e-mail and the help that exist; none while the operator has
 * written no channel. On a phone it sits above the home's fixed bar, so neither covers the other.
 */
export function SupportButton({ frame }: { frame: SiteFrame }) {
  const { whatsapp, email } = frame.support;
  if (!whatsapp && !email) return null;
  const item = "text-text-primary hover:bg-grey-25 flex items-center gap-2.5 rounded-md px-3 py-2 text-sm no-underline";
  return (
    <details className="group fixed right-4 bottom-22 z-30 md:right-6 md:bottom-6">
      <summary
        aria-label={t("support.open")}
        className="bg-primary text-text-contrast dark:bg-primary-dark shadow-darker-md flex size-14 cursor-pointer list-none items-center justify-center rounded-full [&::-webkit-details-marker]:hidden"
      >
        <ChatCircleTextIcon aria-hidden size={26} weight="fill" />
      </summary>
      <div className="border-grey-100 bg-background-paper shadow-darker-md absolute right-0 bottom-full mb-3 flex w-64 flex-col gap-1 rounded-xl border p-2">
        <p className="text-text-secondary-dark px-3 pt-1 pb-2 text-sm">{t("support.title")}</p>
        {whatsapp ? (
          <a className={item} href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer">
            <WhatsappLogoIcon aria-hidden size={20} className="text-success shrink-0" />
            {t("support.whatsapp")}
          </a>
        ) : null}
        {email ? (
          <a className={item} href={`mailto:${email}`}>
            <EnvelopeSimpleIcon aria-hidden size={20} className="text-primary shrink-0" />
            {t("support.email")}
          </a>
        ) : null}
        {frame.help ? (
          <Link className={item} href="/ajuda">
            <LifebuoyIcon aria-hidden size={20} className="text-secondary shrink-0" />
            {t("nav.help")}
          </Link>
        ) : null}
      </div>
    </details>
  );
}
