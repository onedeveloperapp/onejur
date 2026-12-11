// Perfil (parity ID-039): the person's photo, name and time zone, their e-mail and the way to a new password
// (app/_conta/profile-card.tsx), their own WhatsApp (required: by it a hearing is linked to them, the owner,
// 2026-11-14), whether the platform's news reach them by e-mail, and leaving the firm. Each card saves its own part.
// Their own data (export and erasure) has its page beside this one.
import { BellSimpleIcon, SignOutIcon, WhatsappLogoIcon } from "@phosphor-icons/react/ssr";
import {
  identityRefusal,
  identityRefusals,
  identityWords as t,
  readProfile,
} from "../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton, type ActsWords } from "../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { leaveAction } from "./actions.ts";
import { AccountSaid, ProfileCard, saveWords } from "../../../_conta/profile-card.tsx";
import { NewsSwitch, WhatsappForm } from "./profile-forms.tsx";

export const metadata = { title: t("settings.profile") };

function actsWords(): ActsWords {
  return {
    back: t("settings.back"),
    confirm: t("settings.confirm"),
    save: t("settings.save"),
    working: t("settings.working"),
    failed: identityRefusal("failed"),
    errors: identityRefusals(["owner_transfers_first", "not_a_member"]),
  };
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ senha?: string; email?: string }>;
}) {
  const { senha, email } = await searchParams;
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
      <AccountSaid senha={senha} email={email} pending={profile.email_pending} />
      <ProfileCard profile={profile} photo from="perfil" back="/settings?email=novo" />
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
