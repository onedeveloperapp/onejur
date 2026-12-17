// The words of a new authenticator's key (factor-key.tsx), for the factor's page and the device's change: a plain
// module, read by server pages and handed to the island.
import { identityWords as t } from "../../domains/identidade/index.ts";
import type { FactorKeyWords } from "./factor-key.tsx";

export function factorKeyWords(): FactorKeyWords {
  return {
    scan: t("factor.scan"),
    key: t("factor.key"),
    qrAlt: t("factor.qr_alt"),
    phoneLead: t("factor.phone_lead"),
    open: t("factor.open_app"),
    copy: t("factor.copy"),
    copied: t("factor.copied"),
    otherDevice: t("factor.other_device"),
  };
}
