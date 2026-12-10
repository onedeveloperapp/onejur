// The name of the device a sign-in came from (parity ID-014, OP-022), in the words of the catalog: "Chrome no
// Windows", or what of it is known. Segurança and the operator's console of the entries say it the same way.
import { deviceOf } from "../rules.ts";
import { t } from "./words.ts";

export function deviceName(agent: string | null | undefined): string {
  const { browser, system } = deviceOf(agent);
  if (browser && system) {
    return t("security.device", { browser: t(`device.browser.${browser}`), system: t(`device.system.${system}`) });
  }
  if (browser) return t(`device.browser.${browser}`);
  if (system) return t("security.device_system", { system: t(`device.system.${system}`) });
  return t("security.device_unknown");
}
