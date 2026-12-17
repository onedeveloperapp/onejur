// Perfil (parity ID-039): the person's photo, name and time zone, their e-mail and the way to a new password
// (app/_conta/profile-card.tsx), their own WhatsApp (required: by it a hearing is linked to them, the owner,
// 2026-11-14) with whether the urgent lines of their bell reach it too (2026-12-15), whether the platform's news reach them by e-mail, and leaving the firm. Each card saves its own part.
// Their own data (export and erasure) has its page beside this one. The titular leaves only after handing the firm on:
// with other people in it, the card leads to the Equipe, where the titularity passes; alone, the firm closes with
// their account, and the card leads to the request of its deletion on "Seus dados".
import { BellRingingIcon, BellSimpleIcon, SignOutIcon, WhatsappLogoIcon } from "@phosphor-icons/react/ssr";
import {
  identityRefusal,
  identityRefusals,
  identityWords as t,
  readMyDataRequest,
  readProfile,
} from "../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton, type ActsWords } from "../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { leaveAction, setNewsAction, setTeamWhatsappAction } from "./actions.ts";
import { AccountSaid, ProfileCard, saveWords } from "../../../_conta/profile-card.tsx";
import { SettingSwitch, WhatsappForm } from "./profile-forms.tsx";
import { PushDevice } from "./push-device.tsx";
import { WeeklyDigestCard } from "./weekly-digest-card.tsx";
import { atendimentoWords as wa } from "../../../../domains/atendimento/index.ts";
import { pushPublicKey } from "../../../../infra/push/send.ts";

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
  const pushKey = pushPublicKey();
  const read = await readProfile(claims).catch(() => null);
  // Only the titular needs to know whether anybody else is in the firm, to be told the way out that is theirs.
  const others =
    read?.viewer.ok && read.viewer.role === "owner"
      ? await readMyDataRequest(claims)
          .then(({ data }) => (data ? data.owns_others : null))
          .catch(() => null)
      : null;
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
        {profile.whatsapp ? (
          <SettingSwitch
            on={profile.team_whatsapp}
            label={t("profile.team_whatsapp_switch")}
            hint={t("profile.team_whatsapp_hint")}
            words={saveWords()}
            run={setTeamWhatsappAction}
          />
        ) : null}
      </Card>
      {pushKey ? (
        <Card>
          <CardTitle icon={<BellRingingIcon size={22} aria-hidden />} hint={wa("push.hint")}>
            {wa("push.title")}
          </CardTitle>
          <PushDevice
            publicKey={pushKey}
            words={{
              on: wa("push.on"),
              off: wa("push.off"),
              turnOn: wa("push.turn_on"),
              turnOff: wa("push.turn_off"),
              working: wa("push.working"),
              denied: wa("push.denied"),
              unsupported: wa("push.unsupported"),
              failed: wa("push.failed"),
            }}
          />
        </Card>
      ) : null}
      <Card>
        <CardTitle icon={<BellSimpleIcon size={22} aria-hidden />}>{t("profile.news")}</CardTitle>
        <SettingSwitch
          on={profile.news_by_email}
          label={t("profile.news_switch")}
          hint={t("profile.news_hint")}
          words={saveWords()}
          run={setNewsAction}
        />
      </Card>
      <WeeklyDigestCard />
      <Card>
        <CardTitle icon={<SignOutIcon size={22} aria-hidden />}>{t("profile.leave")}</CardTitle>
        {owner && others === false ? (
          <>
            <p className="text-text-secondary-dark text-sm">{t("team.owner_alone")}</p>
            <ButtonLink href="/settings/seus-dados" variant="outline" className="self-start">
              {t("data.ask")}
            </ButtonLink>
          </>
        ) : owner ? (
          <>
            <p className="text-text-secondary-dark text-sm">{t("team.owner_leaves")}</p>
            <ButtonLink href="/equipe" variant="outline" className="self-start">
              {t("team.transfer")}
            </ButtonLink>
          </>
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
