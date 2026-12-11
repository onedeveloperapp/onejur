// What the page of "Dados do escritório" and its side panel share (parity ID-021, ID-022): the words of the form and
// its refusals, and the body of the panel, read when it opens; only who manages the firm account changes the data.
import { UFS } from "@onejur/fields";
import {
  identityRefusal,
  identityRefusals,
  identityWords as t,
  readFirmProfile,
} from "../../../../../domains/identidade/index.ts";
import { readingWords } from "../../../../../domains/ia/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { Skeleton } from "../../../../../ui/skeleton.tsx";
import { OfficeForm, type OfficeWords } from "./office-form.tsx";

const REFUSALS = [
  "firm_name_invalid",
  "postal_code_invalid",
  "uf_invalid",
  "address_incomplete",
  "email_invalid",
  "society_incomplete",
  "office_invalid",
  "not_allowed",
  "no_firm",
  "no_session",
] as const;

function officeWords(): OfficeWords {
  return {
    fields: {
      name: t("firm.field_name"),
      postalCode: t("firm.field_postal"),
      street: t("firm.field_street"),
      number: t("firm.field_number"),
      complement: t("firm.field_complement"),
      district: t("firm.field_district"),
      city: t("firm.field_city"),
      uf: t("firm.field_uf"),
      email: t("firm.field_email"),
      societyUf: t("firm.field_society_uf"),
      societyNumber: t("firm.field_society_number"),
    },
    sectionAddress: t("firm.section_address"),
    sectionSociety: t("firm.section_society"),
    societyLead: t("firm.society_lead"),
    choose: t("settings.choose"),
    looking: t("firm.looking"),
    found: t("firm.cep_found"),
    notFound: t("firm.cep_not_found"),
    save: t("settings.save"),
    saving: t("settings.saving"),
    failed: identityRefusal("failed"),
    errors: identityRefusals(REFUSALS),
    reading: { choose: t("firm.read_choose"), lead: t("firm.read_lead"), ...readingWords() },
    readFilled: t("firm.read_filled"),
    readNotMatch: t("firm.read_not_match"),
    readNothing: t("firm.read_nothing"),
    readMark: t("firm.read_mark"),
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
      values={{
        name: firm.name,
        postalCode: firm.postal_code ?? "",
        street: firm.street ?? "",
        number: firm.number ?? "",
        complement: firm.complement ?? "",
        district: firm.district ?? "",
        city: firm.city ?? "",
        uf: firm.uf ?? "",
        email: firm.email ?? "",
        societyUf: firm.society_uf ?? "",
        societyNumber: firm.society_number ?? "",
      }}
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
