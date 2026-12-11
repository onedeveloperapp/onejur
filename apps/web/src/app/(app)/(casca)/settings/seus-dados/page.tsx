// Seus dados (parity ID-A13): the person's own, beside their profile.
import { identityWords as t, readMyDataRequest } from "../../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { PersonalData } from "../../../../_dados/personal-data.tsx";

export const metadata = { title: t("settings.data") };

export default async function MyDataPage() {
  const claims = await currentClaims();
  const read = claims ? await readMyDataRequest(claims).catch(() => null) : null;
  return (
    <>
      <PageHeader title={t("settings.data")} hint={t("data.hint")} />
      {read?.data ? <PersonalData data={read.data} /> : <CardFailed what={t("data.what")} />}
    </>
  );
}
