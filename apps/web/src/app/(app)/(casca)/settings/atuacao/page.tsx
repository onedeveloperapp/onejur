// Atuação profissional (parity ID-020, TB-111): the person's registrations at the bar, the principal first, each taken
// out in the "⋯" of its row; a new one is added in the side panel. By the principal the firm's pieces and the power of
// attorney say for which bar the lawyer signs. For a partner or a lawyer, how they file in each court's system (their
// way, their court login as a state only, never the login, and their extension's link) and their cloud signature,
// with the acts of /protocolo, the home of the firm's own ways; and, once the firm asked OneJur for its site, whether
// they appear on it (MK-058), their own word alone.
import { DotsThreeIcon, GlobeIcon, IdentificationCardIcon, SignatureIcon, StackIcon } from "@phosphor-icons/react/ssr";
import { formatOab } from "@onejur/fields";
import {
  identityRefusal,
  identityWords as t,
  readPractice,
  type BarRegistration,
} from "../../../../../domains/identidade/index.ts";
import {
  readFilingProfile,
  tribunaisRefusal,
  tribunaisWords,
  type FilingProfile,
} from "../../../../../domains/tribunais/index.ts";
import { SiteMemberForm } from "../../../../../domains/marketing/client.ts";
import {
  marketingIslandWords,
  marketingWords,
  readSiteMember,
  SITE_LIMITS,
  type SiteMemberCard,
} from "../../../../../domains/marketing/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu, type ActsWords } from "../../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { CloudSignature, CourtLogin, ExtensionLink, FirmWays, MyWay } from "../../protocolo/queue-acts.tsx";
import { cloudLineOf, extensionLineOf, loginLineOf, queueWords } from "../../protocolo/queue-words.ts";
import { offeredWays } from "../../protocolo/ways.ts";
import { removeRegistrationAction, saveSiteMemberAction } from "./actions.ts";
import { kindWord, RegistrationSaved, refusals } from "./practice-parts.tsx";
import { CertificateForm, type CertificateWords } from "./certificates-card.tsx";
import { certificateExpiry, stationChecks } from "@onejur/rules/protocolo";

export const metadata = { title: t("settings.practice") };

const MENU_ICON = <DotsThreeIcon size={22} weight="bold" aria-hidden />;

function menuWords(): ActsWords {
  return {
    back: t("settings.back"),
    confirm: t("settings.confirm"),
    save: t("settings.save"),
    working: t("settings.working"),
    failed: identityRefusal("failed"),
    errors: refusals(),
  };
}

function Row({ registration }: { registration: BarRegistration }) {
  const oab = formatOab(registration);
  return (
    <li className="border-grey-100 flex items-center gap-3 border-t py-3 first:border-t-0 first:pt-0">
      <span className="text-text-primary min-w-0 flex-1 truncate font-semibold">{oab}</span>
      <Chip tone={registration.kind === "principal" ? "primary" : "neutral"}>{kindWord(registration.kind)}</Chip>
      <ActsMenu
        label={t("practice.menu", { oab })}
        icon={MENU_ICON}
        acts={[
          {
            key: "remove",
            label: t("practice.remove"),
            title: t("practice.remove_title", { oab }),
            line: t("practice.remove_line"),
            run: removeRegistrationAction.bind(null, registration.id),
          },
        ]}
        words={menuWords()}
      />
    </li>
  );
}

function Line({ children }: { children: string }) {
  return <p className="text-text-secondary-dark m-0 text-sm">{children}</p>;
}

/** "Protocolo nos tribunais" (TB-087, TB-088, TB-098): the person's way in each system, their login and their extension. */
function FilingCard({ profile }: { profile: FilingProfile }) {
  const words = queueWords();
  const ways = new Intl.ListFormat("pt-BR", { style: "long", type: "conjunction" }).format(
    profile.firm_ways.map((way) => words.ways[way]),
  );
  const extension =
    profile.firm_ways.includes("extension") &&
    profile.systems.some((system) => system.screen_ways.includes("extension"));
  return (
    <Card id="protocolo">
      <CardTitle icon={<StackIcon size={22} aria-hidden />} hint={t("practice.filing_hint")}>
        {t("practice.filing_title")}
      </CardTitle>
      {profile.test_firm ? <Notice tone="info">{tribunaisWords("queue.test_firm")}</Notice> : null}
      {profile.firm_decided ? (
        <Line>{t("setup.filing_firm_chosen", { ways })}</Line>
      ) : profile.can_decide ? (
        // Who decides for the firm chooses here, where the card says the firm has not (the review of 2026-12-17,
        // settings-setup-5): never told, as if it were somebody else, that "who decides" will.
        <section className="flex flex-col gap-2">
          <Line>{t("setup.filing_firm_unchosen")}</Line>
          <FirmWays chosen={profile.firm_ways} term={profile.terms.firm} words={words} />
        </section>
      ) : (
        <Line>{t("setup.filing_not_decider")}</Line>
      )}
      {profile.lawyer && profile.systems.length === 0 ? <Line>{t("setup.filing_no_systems")}</Line> : null}
      <ul className="flex flex-col">
        {profile.systems.map((system) => {
          const offered = offeredWays({ screenWays: system.screen_ways }, profile.firm_ways);
          const current = system.chosen && offered.includes(system.chosen) ? system.chosen : "hand";
          return (
            <li
              key={system.key}
              className="border-grey-100 flex flex-col gap-3 border-t py-4 first:border-t-0 first:pt-0 last:pb-0"
            >
              <p className="text-text-primary m-0 font-semibold">{system.name}</p>
              {offered.length > 1 ? (
                <MyWay
                  court={system.court}
                  system={system.system}
                  current={current}
                  offered={offered}
                  term={profile.terms.lawyer}
                  words={words}
                />
              ) : (
                <Line>{words.ways.hand}</Line>
              )}
              {system.chosen === "browser" ? (
                <section className="flex flex-col gap-2">
                  <h3 className="text-text-primary m-0 text-sm font-semibold">{tribunaisWords("login.title")}</h3>
                  <Line>{loginLineOf(system.login)}</Line>
                  <CourtLogin
                    court={system.court}
                    system={system.system}
                    connection={system.login?.connection ?? null}
                    words={words}
                  />
                </section>
              ) : null}
            </li>
          );
        })}
      </ul>
      {extension ? (
        <section className="border-grey-100 flex flex-col gap-2 border-t pt-4">
          <h3 className="text-text-primary m-0 text-sm font-semibold">{tribunaisWords("extension.title")}</h3>
          <Line>{extensionLineOf(profile.extension)}</Line>
          {profile.extension ? null : (
            <a className="text-primary self-start text-sm font-semibold" href="/extensao/onejur-extensao.zip" download>
              {tribunaisWords("extension.download")}
            </a>
          )}
          <ExtensionLink link={profile.extension?.link ?? null} words={words} />
        </section>
      ) : null}
    </Card>
  );
}

/** "Você no site do escritório" (MK-058): drawn once the firm asked OneJur for its site. */
function SiteCard({ card }: { card: SiteMemberCard }) {
  const chip =
    card.answer === "yes"
      ? { tone: "success" as const, text: marketingWords("sitem.chip_in") }
      : card.answer === "no"
        ? { tone: "neutral" as const, text: marketingWords("sitem.chip_out") }
        : { tone: "warning" as const, text: marketingWords("sitem.chip_ask") };
  return (
    <Card id="site">
      <CardTitle
        icon={<GlobeIcon size={22} aria-hidden />}
        hint={marketingWords("sitem.hint")}
        aside={<Chip tone={chip.tone}>{chip.text}</Chip>}
      >
        {marketingWords("sitem.title")}
      </CardTitle>
      <SiteMemberForm
        card={card}
        save={saveSiteMemberAction}
        limits={SITE_LIMITS.memberTitle}
        words={marketingIslandWords(["sitem.", "error."])}
      />
    </Card>
  );
}

/** "Assinatura em nuvem" (TB-074): the CPF declared and the authorization at the PSC, as /protocolo gives them. */
function CloudCard({ profile }: { profile: FilingProfile }) {
  return (
    <Card id="assinatura">
      <CardTitle icon={<SignatureIcon size={22} aria-hidden />} hint={tribunaisWords("cloud.hint")}>
        {tribunaisWords("cloud.title")}
      </CardTitle>
      <Line>{cloudLineOf(profile.cloud, profile.my_cpf)}</Line>
      {profile.cloud?.status === "connected" ? null : (
        <CloudSignature hasCpf={profile.my_cpf !== null} pscs={profile.pscs} words={queueWords()} />
      )}
    </Card>
  );
}

function certificateWords(): CertificateWords {
  return {
    kind: t("practice.cert_kind"),
    kinds: {
      a1: t("practice.cert_kind.a1"),
      a3_token: t("practice.cert_kind.a3_token"),
      a3_card: t("practice.cert_kind.a3_card"),
      cloud: t("practice.cert_kind.cloud"),
    },
    none: t("practice.cert_none"),
    issuer: t("practice.cert_issuer"),
    validUntil: t("practice.cert_valid_until"),
    checks: {
      access: t("practice.cert_check.access"),
      signer: t("practice.cert_check.signer"),
      validity: t("practice.cert_check.validity"),
      authenticator: t("practice.cert_check.authenticator"),
    },
    checksTitle: t("practice.cert_checks"),
    save: t("practice.cert_save"),
    saved: t("practice.cert_saved"),
    working: t("practice.cert_working"),
    failed: t("practice.cert_failed"),
    errors: Object.fromEntries(
      ["certificate_invalid", "system_unknown", "not_allowed"].map((code) => [code, tribunaisRefusal(code)]),
    ),
  };
}

/** The certificate of each system the lawyer files in (TB-077), with when it ends; never the certificate itself. */
function CertificatesCard({ profile }: { profile: FilingProfile }) {
  const today = new Date().toISOString().slice(0, 10);
  const systems = [...new Map(profile.systems.map((s) => [s.system, s])).values()];
  if (systems.length === 0) return null;
  return (
    <Card id="certificados">
      <CardTitle icon={<IdentificationCardIcon size={22} aria-hidden />} hint={t("practice.cert_hint")}>
        {t("practice.cert_title")}
      </CardTitle>
      <ul className="flex flex-col">
        {systems.map((s) => {
          const mine = profile.certificates.find((c) => c.system === s.system) ?? null;
          const expiry = certificateExpiry(mine?.valid_until ?? null, today);
          return (
            <li key={s.system} className="border-grey-100 flex flex-col gap-2 border-b py-3 last:border-b-0">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-text-primary text-sm font-semibold">{s.name}</span>
                {mine && expiry !== "ok" && expiry !== "unknown" ? (
                  <Chip tone={expiry === "expired" ? "error" : "warning"}>{t(`practice.cert_${expiry}`)}</Chip>
                ) : null}
              </span>
              <CertificateForm
                system={s.system}
                checks={stationChecks(s.system)}
                value={mine}
                words={certificateWords()}
              />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export default async function PracticePage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const [read, filing, site] = await Promise.all([
    readPractice(claims).catch(() => null),
    readFilingProfile(claims).catch(() => null),
    readSiteMember(claims).catch(() => "failed" as const),
  ]);
  const add = <ButtonLink href="/settings/atuacao/incluir">{t("practice.add")}</ButtonLink>;
  const some = (read?.viewer.ok && read.registrations.length > 0) === true;
  const header = <PageHeader title={t("settings.practice")} hint={t("practice.hint")} aside={some ? add : undefined} />;
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed title={t("practice.oab")} what={t("practice.what")} />
      </>
    );
  }
  const lawyer = read.viewer.firm_function === "socio" || read.viewer.firm_function === "advogado";
  // MK-066: the card the Site sends a lawyer to answer is said failed with its title, never left out.
  const siteCard =
    site === "failed" ? (
      <div id="site">
        <CardFailed title={marketingWords("sitem.title")} what={marketingWords("sitem.what")} />
      </div>
    ) : site?.asked ? (
      <SiteCard card={site} />
    ) : null;
  return (
    <>
      {header}
      <Card>
        <CardTitle icon={<IdentificationCardIcon size={22} aria-hidden />}>{t("practice.oab")}</CardTitle>
        <RegistrationSaved />
        {!some ? (
          <EmptyState
            icon={<IdentificationCardIcon size={32} aria-hidden />}
            title={t("practice.empty")}
            line={lawyer ? t("practice.empty_lawyer") : t("practice.empty_other")}
            action={add}
          />
        ) : (
          <ul className="flex flex-col">
            {read.registrations.map((registration) => (
              <Row key={registration.id} registration={registration} />
            ))}
          </ul>
        )}
      </Card>
      {lawyer ? siteCard : null}
      {lawyer ? (
        filing?.viewer.ok && filing.profile ? (
          <>
            <FilingCard profile={filing.profile} />
            <CertificatesCard profile={filing.profile} />
            <CloudCard profile={filing.profile} />
          </>
        ) : (
          <CardFailed title={t("practice.filing_title")} what={t("practice.filing_what")} />
        )
      ) : null}
    </>
  );
}
