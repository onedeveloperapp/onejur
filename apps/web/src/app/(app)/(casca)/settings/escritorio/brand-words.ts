// The words of the brand's card (parity ID-032), from the identity domain's catalog, said on the server for both
// places that show it: Dados do escritório and the setup's step "O escritório".
import {
  identityRefusal,
  identityRefusals,
  identityTemplate,
  type FirmBrand,
} from "../../../../../domains/identidade/index.ts";
import type { BrandData, BrandWords } from "./brand-card.tsx";

/** The card's data from the database's row; with no row read, a brand nobody may change here. */
export function brandData(brand: FirmBrand | null): BrandData {
  return {
    logoFileId: brand?.logo_file_id ?? null,
    logoState: brand?.logo_state ?? null,
    logoReason: brand?.logo_reason ?? null,
    logoColor: brand?.logo_color ?? null,
    color: brand?.color ?? null,
    colorFrom: brand?.color_from ?? null,
    canEdit: brand?.can_edit ?? false,
  };
}

const REFUSALS = [
  "not_allowed",
  "factor_due",
  "color_invalid",
  "file_rejected",
  "file_not_sent",
  "file_not_found",
  "upload_failed",
  "image_unreadable",
  "image_too_large",
  "type_not_allowed",
  "too_large",
  "empty",
  "not_uploaded",
  "storage_unavailable",
  "storage_refused",
] as const;

export function brandWords(): BrandWords {
  return {
    title: identityTemplate("brand.title"),
    lead: identityTemplate("brand.lead"),
    noLogo: identityTemplate("brand.no_logo"),
    send: identityTemplate("brand.send"),
    replace: identityTemplate("brand.replace"),
    types: identityTemplate("brand.types"),
    preparing: identityTemplate("brand.preparing"),
    sending: identityTemplate("brand.sending"),
    measuring: identityTemplate("brand.measuring"),
    sent: identityTemplate("brand.sent"),
    logoAlt: identityTemplate("brand.logo_alt"),
    color: identityTemplate("brand.color"),
    colorRead: identityTemplate("brand.color_read"),
    colorChosen: identityTemplate("brand.color_chosen"),
    colorNoneLogo: identityTemplate("brand.color_none_logo"),
    colorNone: identityTemplate("brand.color_none"),
    chooseFirst: identityTemplate("brand.choose_first"),
    choose: identityTemplate("brand.choose"),
    giveBack: identityTemplate("brand.give_back"),
    colorSaved: identityTemplate("brand.color_saved"),
    colorBack: identityTemplate("brand.color_back"),
    light: identityTemplate("brand.light"),
    onlyManagers: identityTemplate("brand.only_managers"),
    failed: identityRefusal("failed"),
    errors: identityRefusals(REFUSALS),
  };
}
