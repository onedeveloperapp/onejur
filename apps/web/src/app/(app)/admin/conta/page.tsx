// Sua conta, the operator's own (parity ID-025, ID-038; D4): the profile and the security of whoever operates, in the
// console, since an operator is in no firm and has no settings of one.
import { identityWords, readProfile } from "../../../../domains/identidade/index.ts";
import { operatorWords as t } from "../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { AccountSaid, ProfileCard } from "../../../_conta/profile-card.tsx";
import { pageAsked, SecurityCards } from "../../../_conta/security.tsx";

export const metadata = { title: t("console.account") };

export default async function OperatorAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string; senha?: string; email?: string }>;
}) {
  const { pagina, senha, email } = await searchParams;
  const claims = await currentClaims();
  const read = claims ? await readProfile(claims).catch(() => null) : null;
  const profile = read?.viewer.ok ? read.profile : null;
  return (
    <>
      <PageHeader title={t("console.account")} hint={t("account.hint")} />
      {profile ? (
        <>
          <AccountSaid senha={senha} email={email} pending={profile.email_pending} />
          <ProfileCard profile={profile} photo={false} from="conta" back="/admin/conta?email=novo" />
        </>
      ) : (
        <CardFailed title={identityWords("profile.data")} what={t("account.what")} />
      )}
      <SecurityCards page={pageAsked(pagina)} base="/admin/conta" />
    </>
  );
}
