// The one way to the firm's WhatsApp vendor (docs/PLANO.md F4; parity AT-001, AT-006, AT-013): the worker's sender for
// a number (the official Cloud API with the firm's token opened from the vault for the declared purpose, or the
// simulator, which never reaches the network and never stands in production), and the secret a delivery is signed with
// (Meta's app secret; the simulator's own, only while the simulator stands). Nothing else builds a provider.
import { MetaProvider } from "@onejur/whatsapp/providers/meta";
import { SimulatorProvider } from "@onejur/whatsapp/simulator";
import type { WhatsAppProvider } from "@onejur/whatsapp/types";
import type { Sql } from "postgres";
import { isProduction, standIn } from "./stand-in.ts";
import { workerVault } from "./vault.ts";

export interface WhatsAppTarget {
  org_id: string;
  provider: "meta" | "openwa" | "simulator";
  connection_id: string | null;
  phone_number_id: string;
}

export type WhatsAppAccess =
  | { kind: "ready"; provider: WhatsAppProvider; report: (ok: boolean, code?: string) => Promise<void> }
  | { kind: "refused"; code: string };

/** The Graph API's version: a setting, never a deploy (the vendor's reference read on 2026-10-09). */
const API_VERSION = "v25.0";

export async function whatsappSender(sql: Sql, target: WhatsAppTarget, purpose: string): Promise<WhatsAppAccess> {
  const none = async () => {};
  if (target.provider === "simulator") {
    if (isProduction()) return { kind: "refused", code: "simulator_in_production" };
    return { kind: "ready", provider: new SimulatorProvider(), report: none };
  }
  if (target.provider === "openwa") return { kind: "refused", code: "openwa_not_ready" };
  if (!target.connection_id) return { kind: "refused", code: "account_missing" };
  const vault = workerVault(sql);
  if (!vault) return { kind: "refused", code: "vault_unavailable" };
  const place = { orgId: target.org_id, connectionId: target.connection_id };
  const opened = await vault.open(place, purpose);
  if (opened.kind !== "opened" || !opened.payload.access_token) return { kind: "refused", code: "account_unavailable" };
  return {
    kind: "ready",
    provider: new MetaProvider({
      accessToken: opened.payload.access_token,
      phoneNumberId: target.phone_number_id,
      wabaId: opened.payload.waba_id ?? "",
      apiVersion: API_VERSION,
    }),
    report: (ok, code) => vault.report(place, ok, code ?? null),
  };
}

/** The secret a delivery of a provider is signed with, or null when this environment takes none from it. */
export function deliverySecret(provider: "meta" | "simulator"): string | null {
  if (provider === "meta") return process.env.META_APP_SECRET?.trim() || null;
  return standIn("WHATSAPP_SIMULATOR") ? process.env.WHATSAPP_SIMULATOR_SECRET?.trim() || null : null;
}

/** Whether the simulator stands here: development and previews, never production. */
export function whatsappSimulatorOn(): boolean {
  return standIn("WHATSAPP_SIMULATOR");
}
