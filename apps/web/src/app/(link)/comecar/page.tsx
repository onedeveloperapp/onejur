// The start of an account in no firm (parity ID-015; D3, D5): the invitations addressed to the person's confirmed
// e-mail, to found the firm the operator invited them to found or to join a firm. With none, the account waits for an
// invitation, and the page says who gives it.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  gateFor,
  identityWords as t,
  readMyInvitations,
  type FirmFunction,
} from "../../../domains/identidade/index.ts";
import { currentClaims } from "../../../infra/session.ts";
import { Button, ButtonLink } from "../../../ui/button.tsx";
import { Card } from "../../../ui/card.tsx";
import { Logo } from "../../../ui/logo.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { signOutAction } from "../../actions/sign-out.ts";
import { FoundForm, JoinForm } from "./start-forms.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

const FUNCTIONS: readonly FirmFunction[] = ["socio", "advogado", "controladoria", "atendimento"];
const ERRORS = [
  "already_in_firm",
  "invitation_not_found",
  "invitation_used",
  "invitation_revoked",
  "invitation_expired",
  "invitation_other_email",
  "seats_full",
  "email_not_confirmed",
  "factor_required",
  "firm_name_invalid",
  "function_required",
  "operator_no_firm",
  "no_session",
] as const;

export default async function StartPage() {
  const claims = await currentClaims();
  if (!claims) redirect("/entrar?next=%2Fcomecar");
  const read = await readMyInvitations(claims).catch(() => null);
  if (read && (read.viewer.code !== "no_firm" || read.viewer.terms_due)) {
    redirect(gateFor(read.viewer, "/comecar") ?? "/inicio");
  }
  if (read?.viewer.operator) redirect("/admin");
  const errors = Object.fromEntries(ERRORS.map((code) => [code, t(`error.${code}`)]));
  const failed = t("error.failed");
  const invitations = read?.invitations ?? [];
  return (
    <div className="flex flex-col gap-6 py-10">
      <Logo />
      <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("start.title")}</h1>
      {!read ? <Notice tone="error">{t("start.unreadable")}</Notice> : null}
      {invitations.map((invitation) =>
        invitation.kind === "found" ? (
          <Card key={invitation.id} className="flex flex-col gap-4">
            <h2 className="text-text-primary-dark text-lg font-bold">{t("start.found_title")}</h2>
            <p className="text-text-secondary-dark">{t("start.found_lead")}</p>
            <FoundForm
              invitation={invitation.id}
              firmName={invitation.firm_name ?? ""}
              functions={FUNCTIONS.map((value) => ({ value, label: t(`function.${value}`) }))}
              words={{
                errors,
                failed,
                name: t("start.firm_name"),
                fn: t("start.your_function"),
                choose: t("start.choose_function"),
                found: t("start.found"),
                founding: t("start.founding"),
              }}
            />
          </Card>
        ) : (
          <Card key={invitation.id} className="flex flex-col gap-4">
            <h2 className="text-text-primary-dark text-lg font-bold">
              {t("start.join_title", { firm: invitation.firm_name ?? "" })}
            </h2>
            <p className="text-text-secondary-dark">
              {invitation.inviter_name
                ? t("start.join_lead_by", {
                    inviter: invitation.inviter_name,
                    function: invitation.firm_function ? t(`function.${invitation.firm_function}`) : "",
                  })
                : t("start.join_lead", {
                    function: invitation.firm_function ? t(`function.${invitation.firm_function}`) : "",
                  })}
            </p>
            <JoinForm
              invitation={invitation.id}
              words={{ errors, failed, join: t("start.join"), joining: t("start.joining") }}
            />
          </Card>
        ),
      )}
      {read && invitations.length === 0 ? (
        <div className="flex flex-col gap-2">
          <h2 className="text-text-primary-dark text-lg font-bold">{t("start.none_title")}</h2>
          <p className="text-text-secondary-dark">{t("start.none_line")}</p>
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <form action={signOutAction}>
          <Button type="submit" variant="text" size="sm">
            {t("sign_out")}
          </Button>
        </form>
        <ButtonLink href="/comecar/seus-dados" variant="text" size="sm">
          {t("data.link")}
        </ButtonLink>
      </div>
    </div>
  );
}
