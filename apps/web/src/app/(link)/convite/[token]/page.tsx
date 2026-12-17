// The page of an invitation (parity ID-002, ID-018; D5), public by its token in the light layout: whose firm, who
// invites, as what, and the invited address masked. The link alone gives nothing: accepting asks the account whose
// confirmed address is the one invited. No tracker, no referrer, out of the index.
import type { Metadata } from "next";
import Link from "next/link";
import {
  identityWords as t,
  maskEmail,
  readInvitation,
  readTermsAsked,
  type InvitationPreview,
} from "../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ButtonLink, Button } from "../../../../ui/button.tsx";
import { Logo } from "../../../../ui/logo.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { signOutAction } from "../../../actions/sign-out.ts";
import { CreateAccountForm, type CreateWords } from "./create-account-form.tsx";
import { LOCALE } from "@onejur/content";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

const day = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const ERROR_CODES = [
  "name_short",
  "password_weak",
  "already_registered",
  "rate_limited",
  "email_unavailable",
  "invitation_closed",
  "unavailable",
] as const;

function createWords(email: string): CreateWords {
  return {
    name: t("field.name"),
    password: {
      label: t("field.password_new"),
      rules: {
        length: t("password.rule.length"),
        upper: t("password.rule.upper"),
        lower: t("password.rule.lower"),
        symbol: t("password.rule.symbol"),
      },
      met: t("password.rule.met"),
      missing: t("password.rule.missing"),
    },
    create: t("invitation.create"),
    creating: t("invitation.creating"),
    terms: t("invitation.terms"),
    sentTitle: t("invitation.sent_title"),
    sentLine: t("invitation.sent_line", { email }),
    resend: t("invitation.resend"),
    resendWait: t("invitation.resend_wait", { seconds: "{seconds}" }),
    resent: t("invitation.resent"),
    errors: Object.fromEntries(ERROR_CODES.map((code) => [code, t(`error.${code}`)])),
    failed: t("error.failed"),
  };
}

function Heading({ invitation, email }: { invitation: InvitationPreview; email: string }) {
  const firm = invitation.firm_name ?? "";
  const fn = invitation.firm_function ? t(`function.${invitation.firm_function}`) : "";
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-text-primary-dark text-2xl font-extrabold">
        {invitation.kind === "found" ? t("invitation.found_title") : t("invitation.join_title", { firm })}
      </h1>
      <p className="text-text-secondary-dark">
        {invitation.kind === "found"
          ? t("invitation.found_lead", { email, firm })
          : invitation.inviter_name
            ? t("invitation.join_lead_by", { inviter: invitation.inviter_name, email, function: fn })
            : t("invitation.join_lead", { email, function: fn })}
      </p>
    </div>
  );
}

/** A link that opens no invitation is no way in for who has no account yet: "Entrar" is offered as theirs who have one. */
function HaveAccount() {
  return (
    <p className="text-text-secondary-dark m-0 flex flex-wrap items-center gap-x-2 text-sm">
      {t("invitation.any_account")}
      <ButtonLink href="/entrar" variant="text" size="sm">
        {t("invitation.sign_in")}
      </ButtonLink>
    </p>
  );
}

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invitation = await readInvitation(token).catch(() => null);
  if (!invitation) {
    return (
      <div className="flex flex-col gap-6">
        <Logo />
        <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("invitation.missing_title")}</h1>
        <Notice tone="warning">{t("invitation.missing")}</Notice>
        <HaveAccount />
      </div>
    );
  }
  const email = maskEmail(invitation.email);
  const here = `/convite/${token}`;
  const claims = await currentClaims();
  const signedEmail = typeof claims?.email === "string" ? claims.email.toLowerCase() : null;

  let body;
  if (invitation.state !== "open") {
    body = (
      <>
        <Notice tone={invitation.state === "used" ? "info" : "warning"}>{t(`invitation.${invitation.state}`)}</Notice>
        {invitation.state === "used" ? (
          <ButtonLink href="/entrar" variant="outline" className="self-start">
            {t("invitation.sign_in")}
          </ButtonLink>
        ) : (
          <HaveAccount />
        )}
      </>
    );
  } else if (claims && signedEmail === invitation.email) {
    body = (
      <>
        <p className="text-text-secondary-dark">{t("invitation.signed_in")}</p>
        <ButtonLink href="/comecar" className="self-start">
          {t("invitation.continue")}
        </ButtonLink>
      </>
    );
  } else if (claims) {
    body = (
      <>
        <Notice tone="warning">{t("invitation.other_account", { email })}</Notice>
        <form action={signOutAction}>
          <input type="hidden" name="next" value={here} />
          <Button type="submit" variant="outline">
            {t("invitation.sign_out")}
          </Button>
        </form>
      </>
    );
  } else {
    // A text that cannot be read now is asked at the first entry instead.
    const terms = await readTermsAsked().catch(() => []);
    body = (
      <>
        <CreateAccountForm token={token} terms={terms} words={createWords(email)} />
        <p className="text-text-secondary-dark text-sm">
          {t("invitation.have_account")}{" "}
          <Link href={`/entrar?next=${encodeURIComponent(here)}`} className="font-semibold">
            {t("invitation.sign_in")}
          </Link>
        </p>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6 py-10">
      <Logo />
      <Heading invitation={invitation} email={email} />
      {invitation.state === "open" ? (
        <p className="text-text-muted text-sm">{t("invitation.until", { day: day.format(invitation.expires_at) })}</p>
      ) : null}
      {body}
    </div>
  );
}
