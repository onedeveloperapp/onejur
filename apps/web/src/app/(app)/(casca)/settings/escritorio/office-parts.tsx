// What the page of "Dados do escritório" and its side panel share (parity ID-021, ID-022): the words of the form and
// its refusals, and the body of the panel, read when it opens; only who manages the firm account changes the data.
import { UFS } from "@onejur/fields";
import {
  identityRefusal,
  identityRefusals,
  identityWords as t,
  readFirmProfile,
} from "../../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { Skeleton } from "../../../../../ui/skeleton.tsx";
import { OfficeForm, type OfficeWords } from "./office-form.tsx";
import { officeFieldsWords, officeRead, officeValues } from "./office-words.ts";

const REFUSALS = [
  "firm_name_invalid",
  "postal_code_invalid",
  "uf_invalid",
  "address_incomplete",
  "email_invalid",
  "society_incomplete",
  "cnpj_invalid",
  "phone_invalid",
  "office_invalid",
  "not_allowed",
  "no_firm",
  "no_session",
] as const;

function officeWords(): OfficeWords {
  return {
    fields: officeFieldsWords(),
    save: t("settings.save"),
    saving: t("settings.saving"),
    failed: identityRefusal("failed"),
    errors: identityRefusals(REFUSALS),
  };
}

export async function OfficeBody({ inPanel }: { inPanel: boolean }) {
  const claims = await currentClaims();
  const read = claims ? await readFirmProfile(claims).catch(() => null) : null;
  if (!read || !read.viewer.ok || !read.firm) return <CardFailed what={t("firm.what")} className="border-0 p-0" />;
  const { firm } = read;
  if (!firm.can_edit) return <Notice tone="info">{t("firm.only_managers")}</Notice>;
  return (
    <OfficeForm
      values={officeValues(firm)}
      read={officeRead(firm)}
      ufs={UFS.map((uf) => ({ value: uf, label: uf }))}
      inPanel={inPanel}
      words={officeWords()}
    />
  );
}

export function OfficeSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-11 rounded-md" />
      ))}
      <Skeleton className="h-11 w-32 rounded-md" />
    </div>
  );
}
