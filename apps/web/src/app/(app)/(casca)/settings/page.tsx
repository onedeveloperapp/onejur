// Perfil (parity ID-039): the person's name and time zone, their e-mail and the way to a new password, their own
// WhatsApp (required: by it a hearing is linked to them, the owner, 2026-11-14), whether the platform's news reach
// them by e-mail, and leaving the firm. Each card saves its own part. A photo, a change of e-mail and the person's own
// data (export and erasure) come with their parts of F1.
import { BellSimpleIcon, SignOutIcon, UserCircleIcon, WhatsappLogoIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import {
  identityRefusal,
  identityWords as t,
  readProfile,
  type IdentidadeKey,
} from "../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton, type ActsWords } from "../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { leaveAction } from "./actions.ts";
import { NewsSwitch, ProfileForm, WhatsappForm, type SaveWords } from "./profile-forms.tsx";

export const metadata = { title: t("settings.profile") };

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

function saveWords(): SaveWords {
  return {
    save: t("settings.save"),
    saving: t("settings.saving"),
    saved: t("settings.saved"),
    unchanged: t("settings.unchanged"),
    failed: identityRefusal("failed"),
    errors: Object.fromEntries(SAVE_CODES.map((code) => [code, identityRefusal(code)])),
  };
}

function actsWords(): ActsWords {
  return {
    back: t("settings.back"),
    confirm: t("settings.confirm"),
    save: t("settings.save"),
    working: t("settings.working"),
    failed: identityRefusal("failed"),
    errors: Object.fromEntries(
      (["owner_transfers_first", "not_a_member", "no_firm", "no_session"] as const).map((code) => [
        code,
        identityRefusal(code),
      ]),
    ),
  };
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-text-muted text-sm">{label}</span>
      <span className="text-text-primary">{children}</span>
    </div>
  );
}

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ senha?: string }> }) {
  const newPassword = (await searchParams).senha === "nova";
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readProfile(claims).catch(() => null);
  const header = <PageHeader title={t("settings.profile")} hint={t("profile.hint")} />;
  if (!read || !read.viewer.ok || !read.profile) {
    return (
      <>
        {header}
        <CardFailed what={t("profile.what")} />
      </>
    );
  }
  const { profile, viewer } = read;
  const owner = viewer.role === "owner";
  return (
    <>
      {header}
      {newPassword ? <Notice tone="success">{t("profile.password_saved")}</Notice> : null}
      <Card>
        <CardTitle icon={<UserCircleIcon size={22} aria-hidden />}>{t("profile.data")}</CardTitle>
        <ProfileForm
          name={profile.display_name ?? ""}
          timeZone={profile.time_zone}
          zones={zoneOptions(profile.time_zone)}
          labels={{ name: t("profile.field_name"), zone: t("profile.field_zone") }}
          words={saveWords()}
        />
        <div className="border-grey-100 mt-2 grid gap-4 border-t pt-4 sm:grid-cols-2">
          {typeof claims.email === "string" && claims.email ? (
            <Fact label={t("profile.email")}>{claims.email}</Fact>
          ) : null}
          <Fact label={t("profile.password")}>
            <ButtonLink href="/senha/nova?de=perfil" variant="text" size="sm" className="-ml-2">
              {t("profile.change_password")}
            </ButtonLink>
          </Fact>
        </div>
      </Card>
      <Card>
        <CardTitle icon={<WhatsappLogoIcon size={22} aria-hidden />} hint={t("profile.whatsapp_hint")}>
          {t("profile.whatsapp")}
        </CardTitle>
        {profile.whatsapp ? null : <Notice tone="warning">{t("profile.whatsapp_missing")}</Notice>}
        <WhatsappForm
          whatsapp={profile.whatsapp}
          label={t("profile.whatsapp_field")}
          words={{ ...saveWords(), savedWhatsapp: t("profile.whatsapp_saved") }}
        />
      </Card>
      <Card>
        <CardTitle icon={<BellSimpleIcon size={22} aria-hidden />}>{t("profile.news")}</CardTitle>
        <NewsSwitch
          on={profile.news_by_email}
          label={t("profile.news_switch")}
          hint={t("profile.news_hint")}
          words={saveWords()}
        />
      </Card>
      <Card>
        <CardTitle icon={<SignOutIcon size={22} aria-hidden />}>{t("profile.leave")}</CardTitle>
        {owner ? (
          <p className="text-text-secondary-dark text-sm">{t("team.owner_leaves")}</p>
        ) : (
          <>
            <p className="text-text-secondary-dark text-sm">{t("team.leave_line")}</p>
            <ConfirmButton
              className="self-start"
              act={{
                key: "leave",
                label: t("team.leave"),
                title: t("team.leave_title"),
                line: t("team.leave_line"),
                run: leaveAction,
              }}
              words={actsWords()}
            />
          </>
        )}
      </Card>
    </>
  );
}
