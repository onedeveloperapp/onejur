// The invitations to found a firm (parity OP-001; D5): the operator invites an address to found a firm and
// follows the invitations; once one is used, its firm is in the list of firms. The account, never its content (D43).
import { EnvelopeSimpleIcon } from "@phosphor-icons/react/ssr";
import { readFoundingInvitations, operatorRefusals, operatorWords as t } from "../../../../domains/operador/index.ts";
import { currentClaims, requestOrigin } from "../../../../infra/session.ts";
import { Chip } from "../../../../ui/chip.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { revokeFoundingAction } from "./actions.ts";
import { InviteFounderForm } from "./invite-form.tsx";
import { LOCALE } from "@onejur/content";

const day = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const ERRORS = ["email_invalid", "firm_name_invalid"] as const;

export default async function AdminInvitations() {
  const claims = await currentClaims();
  const read = claims ? await readFoundingInvitations(claims).catch(() => null) : null;
  const origin = await requestOrigin();
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("console.invitations")}</h1>
        <p className="text-text-secondary-dark">{t("firms.lead")}</p>
      </div>
      <Card className="flex flex-col gap-4">
        <CardTitle>{t("invite.title")}</CardTitle>
        <InviteFounderForm
          origin={origin}
          words={{
            email: t("invite.email"),
            firm: t("invite.firm"),
            send: t("invite.send"),
            sending: t("invite.sending"),
            done: t("invite.done"),
            copy: t("invite.copy"),
            copied: t("invite.copied"),
            errors: operatorRefusals(ERRORS),
            failed: t("error.failed"),
          }}
        />
      </Card>
      <Card className="flex flex-col gap-4">
        <CardTitle>{t("list.title")}</CardTitle>
        {!read ? (
          <Notice tone="error">{t("list.unreadable")}</Notice>
        ) : read.invitations.length === 0 ? (
          <EmptyState icon={<EnvelopeSimpleIcon size={32} aria-hidden />} title={t("list.empty")} />
        ) : (
          <ul className="divide-grey-100 flex flex-col divide-y">
            {read.invitations.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 flex-col">
                  <span className="text-text-primary truncate font-semibold">{invitation.firm_name}</span>
                  <span className="text-text-muted truncate text-sm">
                    {invitation.email} · {t("list.until", { day: day.format(invitation.expires_at) })}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Chip
                    tone={invitation.state === "open" ? "info" : invitation.state === "used" ? "success" : "neutral"}
                  >
                    {t(`state.${invitation.state}`)}
                  </Chip>
                  {invitation.state === "open" ? (
                    <form action={revokeFoundingAction}>
                      <input type="hidden" name="invitation" value={invitation.id} />
                      <button type="submit" className="text-text-primary text-sm font-semibold underline">
                        {t("list.revoke")}
                      </button>
                    </form>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
