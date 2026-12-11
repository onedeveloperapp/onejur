// The person's own account (parity ID-039): their photo in the firm, their name and time zone, the address they sign in
// with, changed by the links the service sends, and the way to a new password. The same card in the firm's settings
// and in the operator's console, where there is no firm and so no photo.
import { UserCircleIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import {
  identityRefusal,
  identityRefusals,
  identityTemplate,
  identityWords as t,
  type IdentidadeKey,
  type MyProfile,
} from "../../domains/identidade/index.ts";
import { ButtonLink } from "../../ui/button.tsx";
import { Card, CardTitle } from "../../ui/card.tsx";
import { Notice } from "../../ui/notice.tsx";
import { ProfileForm, type SaveWords } from "../(app)/(casca)/settings/profile-forms.tsx";
import { EmailChange } from "./email-change.tsx";
import { PhotoField } from "./photo-field.tsx";

/** The zones of Brazil, by how far each is from Brasília; a zone the person has from elsewhere is kept as its name. */
const ZONES = ["America/Sao_Paulo", "America/Manaus", "America/Rio_Branco", "America/Noronha"] as const;

function zoneOptions(current: string) {
  const options = ZONES.map((zone) => ({ value: zone, label: t(`profile.zone.${zone}` as IdentidadeKey) }));
  return (ZONES as readonly string[]).includes(current) ? options : [...options, { value: current, label: current }];
}

const SAVE_CODES = [
  "name_short",
  "time_zone_invalid",
  "whatsapp_required",
  "whatsapp_invalid",
  "whatsapp_of_colleague",
  "invalid",
  "no_session",
] as const;

export function saveWords(): SaveWords {
  return {
    save: t("settings.save"),
    saving: t("settings.saving"),
    saved: t("settings.saved"),
    unchanged: t("settings.unchanged"),
    failed: identityRefusal("failed"),
    errors: identityRefusals(SAVE_CODES),
  };
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-text-muted text-sm">{label}</span>
      <div className="text-text-primary break-words">{children}</div>
    </div>
  );
}

function Photo({ profile }: { profile: MyProfile }) {
  return (
    <PhotoField
      name={profile.display_name ?? ""}
      photo={profile.photo_state === "rejected" ? null : profile.photo_file_id}
      state={profile.photo_state}
      words={{
        label: t("profile.photo"),
        send: t("profile.photo_send"),
        change: t("profile.photo_change"),
        remove: t("profile.photo_remove"),
        preparing: t("profile.photo_preparing"),
        sending: t("profile.photo_sending"),
        measuring: t("profile.photo_measuring"),
        set: t("profile.photo_set"),
        removed: t("profile.photo_removed"),
        failed: t("profile.photo_failed"),
        errors: {
          ...identityRefusals(["file_not_sent", "upload_failed", "storage_unavailable", "storage_refused"]),
          image_unreadable: t("profile.photo_unreadable"),
          file_rejected: t("profile.photo_unreadable"),
        },
      }}
    />
  );
}

/** `from` is where the new password comes back to; `back`, where the links of a new address do. */
export function ProfileCard({
  profile,
  photo,
  from,
  back,
}: {
  profile: MyProfile;
  photo: boolean;
  from: "perfil" | "conta";
  back: string;
}) {
  return (
    <Card>
      <CardTitle icon={<UserCircleIcon size={22} aria-hidden />}>{t("profile.data")}</CardTitle>
      {photo ? <Photo profile={profile} /> : null}
      <ProfileForm
        name={profile.display_name ?? ""}
        timeZone={profile.time_zone}
        zones={zoneOptions(profile.time_zone)}
        labels={{ name: t("profile.field_name"), zone: t("profile.field_zone") }}
        words={saveWords()}
      />
      <div className="border-grey-100 mt-2 grid gap-4 border-t pt-4 sm:grid-cols-2">
        <Fact label={t("profile.email")}>
          {profile.email ?? ""}
          <EmailChange
            back={back}
            words={{
              change: t("profile.email_change"),
              field: t("profile.email_new"),
              send: t("profile.email_send"),
              sending: t("profile.email_sending"),
              back: t("settings.back"),
              sent: identityTemplate("profile.email_sent"),
              failed: identityRefusal("failed"),
              errors: identityRefusals([
                "email_invalid",
                "email_same",
                "email_taken",
                "email_unavailable",
                "rate_limited",
                "in_visit",
              ]),
            }}
          />
        </Fact>
        <Fact label={t("profile.password")}>
          <ButtonLink href={`/senha/nova?de=${from}`} variant="text" size="sm" className="-ml-4">
            {t("profile.change_password")}
          </ButtonLink>
        </Fact>
      </div>
      {profile.email_pending ? (
        <Notice tone="info">{t("profile.email_pending", { email: profile.email_pending })}</Notice>
      ) : null}
    </Card>
  );
}

/** What an act that left this page came to, said when it returns: the new password, the new address. */
export function AccountSaid({ senha, email, pending }: { senha?: string; email?: string; pending: string | null }) {
  if (senha === "nova") return <Notice tone="success">{t("profile.password_saved")}</Notice>;
  if (email === "novo" && pending === null) return <Notice tone="success">{t("profile.email_changed")}</Notice>;
  return null;
}
