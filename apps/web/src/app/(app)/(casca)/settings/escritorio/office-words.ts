// The words of the firm's name and office as fields (parity ID-021 to ID-023), and the fields as the page reads them,
// shared by "Dados do escritório", its side panel and the setup's step "O escritório".
import { readingWords } from "../../../../../domains/ia/index.ts";
import { identityRefusals, identityWords as t, type FirmProfile } from "../../../../../domains/identidade/index.ts";
import type { OfficeFieldsWords, OfficeReadGroup, OfficeValues } from "./office-fields.tsx";
import { LOCALE } from "@onejur/content";

const REFUSALS = ["not_allowed"] as const;

export function officeFieldsWords(): OfficeFieldsWords {
  const reading = readingWords();
  return {
    fields: {
      name: t("firm.field_name"),
      email: t("firm.field_email"),
      phone: t("firm.field_phone"),
      postalCode: t("firm.field_postal"),
      street: t("firm.field_street"),
      number: t("firm.field_number"),
      complement: t("firm.field_complement"),
      district: t("firm.field_district"),
      city: t("firm.field_city"),
      uf: t("firm.field_uf"),
      societyUf: t("firm.field_society_uf"),
      societyNumber: t("firm.field_society_number"),
      cnpj: t("firm.field_cnpj"),
    },
    sectionAddress: t("firm.section_address"),
    addressLead: t("setup.office_blank"),
    sectionSociety: t("firm.section_society"),
    societyLead: t("firm.society_lead"),
    choose: t("settings.choose"),
    looking: t("firm.looking"),
    found: t("firm.cep_found"),
    notFound: t("firm.cep_not_found"),
    byHand: t("firm.cep_by_hand"),
    reading: {
      choose: t("firm.read_choose"),
      lead: t("firm.read_lead"),
      ...reading,
      errors: { ...reading.errors, ...identityRefusals(REFUSALS) },
    },
    readFilled: t("firm.read_filled"),
    readNotMatch: t("firm.read_not_match"),
    readNothing: t("firm.read_nothing"),
    readMark: t("firm.read_mark"),
  };
}

export function officeValues(firm: FirmProfile | null): OfficeValues {
  return {
    name: firm?.name ?? "",
    email: firm?.email ?? "",
    phone: firm?.phone ?? "",
    postalCode: firm?.postal_code ?? "",
    street: firm?.street ?? "",
    number: firm?.number ?? "",
    complement: firm?.complement ?? "",
    district: firm?.district ?? "",
    city: firm?.city ?? "",
    uf: firm?.uf ?? "",
    societyUf: firm?.society_uf ?? "",
    societyNumber: firm?.society_number ?? "",
    cnpj: firm?.cnpj ?? "",
  };
}

const GROUPS: readonly OfficeReadGroup[] = ["address", "email", "phone", "society", "cnpj"];

/** What OneJur read and nobody confirmed yet, in the order of the form. */
export function officeRead(firm: FirmProfile | null): OfficeReadGroup[] {
  return GROUPS.filter((group) => firm?.read_fields?.includes(group));
}

/** The marked data in words: "o endereço, o e-mail e o CNPJ". */
export function officeReadWords(read: readonly OfficeReadGroup[]): string {
  const names: Record<OfficeReadGroup, string> = {
    address: t("firm.read_address"),
    email: t("firm.read_email"),
    phone: t("firm.read_phone"),
    society: t("firm.read_society"),
    cnpj: t("firm.read_cnpj"),
  };
  return new Intl.ListFormat(LOCALE, { type: "conjunction" }).format(read.map((group) => names[group]));
}
