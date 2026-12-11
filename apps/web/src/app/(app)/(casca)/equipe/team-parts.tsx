// What the team's page and its panel share (parity ID-016, ID-017, ID-019): the words of the functions and roles, the
// refusals a team act may meet, and the body of the invitation, read when it is shown.
import {
  identityRefusal,
  identityRefusals,
  identityWords as t,
  readTeam,
  type FirmFunction,
  type FirmRole,
} from "../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { Skeleton } from "../../../../ui/skeleton.tsx";
import { InviteForm } from "./invite-form.tsx";
import { LOCALE } from "@onejur/content";

export const FUNCTIONS: readonly FirmFunction[] = ["socio", "advogado", "controladoria", "atendimento"];

export const DAY = new Intl.DateTimeFormat(LOCALE, {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

export function functionOptions(): { value: string; label: string }[] {
  return FUNCTIONS.map((value) => ({ value, label: t(`function.${value}`) }));
}

export function roleWord(role: FirmRole): string {
  return t(`role.${role}`);
}

/** The words of the codes a team act may be refused with, for the islands that say them. */
export function refusals(codes: readonly string[]): Record<string, string> {
  return identityRefusals(codes);
}

const INVITE_CODES = [
  "email_invalid",
  "already_member",
  "invitations_limit",
  "seats_full",
  "only_owner_invites_admin",
  "role_invalid",
  "not_allowed",
  "no_firm",
  "invalid",
  "no_session",
] as const;

/** The invitation, for who manages the firm: refused in words to anyone else, and said full when the seats are. */
export async function InviteBody() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readTeam(claims).catch(() => null);
  // Everything is decided before the first element: the copy rules read the text between two tags as copy.
  const readable = read?.viewer.ok === true;
  const mine = readable ? read.viewer.role : null;
  const manages = mine === "owner" || mine === "admin";
  const seats = read?.seats ?? null;
  const full = seats?.seats_max != null && seats.members + seats.invitations >= seats.seats_max;
  const roles = (mine === "owner" ? (["member", "admin"] as const) : (["member"] as const)).map((value) => ({
    value,
    label: roleWord(value),
  }));
  if (readable === false) return <CardFailed what={t("team.what")} className="border-0 p-0" />;
  if (manages === false) return <Notice tone="warning">{identityRefusal("not_allowed")}</Notice>;
  if (full) return <Notice tone="warning">{t("team.seats_full")}</Notice>;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-text-secondary-dark text-sm">{t("team.invite_lead")}</p>
      <InviteForm
        roles={roles}
        functions={functionOptions()}
        words={{
          email: t("team.field_email"),
          role: t("team.field_role"),
          fn: t("team.field_function"),
          choose: t("team.choose"),
          send: t("team.invite"),
          sending: t("team.inviting"),
          done: t("team.invited", { email: "{email}" }),
          copy: t("team.copy"),
          copied: t("team.copied"),
          errors: refusals(INVITE_CODES),
          failed: identityRefusal("failed"),
        }}
      />
    </div>
  );
}

export function InviteSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <Skeleton className="h-[18px] w-64" />
      <Skeleton className="h-11 rounded-md" />
      <Skeleton className="h-11 rounded-md" />
      <Skeleton className="h-11 rounded-md" />
    </div>
  );
}
