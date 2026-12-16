// The one way to the firm's WhatsApp vendor (docs/PLANO.md F4; parity AT-001, AT-006, AT-013): the worker's sender for
// a number (the official Cloud API with the firm's token opened from the vault for the declared purpose, WhatsApp Web
// through the platform's OpenWA, or the simulator, which never reaches the network, never stands in production and
// serves only a firm whose simulators the operator keeps on, the user, 2026-12-16), and the secret a delivery is signed
// with (Meta's app secret; the simulator's own, only while the simulator stands).
// Nothing else builds a provider.
//
// OpenWA (the user, 2026-12-15: the way of the pilot) lives on the VPS's own network and only the worker speaks to it,
// both ways: OPENWA_URL is its address there, OPENWA_API_KEY the platform's key, OPENWA_WEBHOOK_URL the worker's own
// door where a session delivers (infra/worker/openwa-ingress.ts), signed with OPENWA_WEBHOOK_SECRET. All four are in
// worker.env alone; the app has none, so it never reaches OpenWA.
import { MetaProvider } from "@onejur/whatsapp/providers/meta";
import { OpenWaProvider, openWaSessions } from "@onejur/whatsapp/providers/openwa";
import { SimulatorProvider } from "@onejur/whatsapp/simulator";
import type { WhatsAppProvider } from "@onejur/whatsapp/types";
import type { Sql } from "postgres";
import { firmSimulated, isProduction, standIn } from "./stand-in.ts";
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
    if (!(await firmSimulated(sql, target.org_id))) return { kind: "refused", code: "simulator_off" };
    return { kind: "ready", provider: new SimulatorProvider(), report: none };
  }
  if (target.provider === "openwa") {
    const provider = webSender(target.phone_number_id);
    return provider ? { kind: "ready", provider, report: none } : { kind: "refused", code: "openwa_not_configured" };
  }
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

/**
 * Whether the simulator is offered here: development and previews, never production; a firm connects it only while the
 * operator keeps its simulators on (api.whatsapp_connect).
 */
export function whatsappSimulatorOn(): boolean {
  return standIn("WHATSAPP_SIMULATOR");
}

/** The platform's OpenWA as the worker reaches it, or null where it is not configured (the app, a machine with none). */
export function openWaPlatform(): {
  baseUrl: string;
  apiKey: string;
  webhookUrl: string;
  webhookSecret: string;
} | null {
  const baseUrl = process.env.OPENWA_URL?.trim();
  const apiKey = process.env.OPENWA_API_KEY?.trim();
  const webhookUrl = process.env.OPENWA_WEBHOOK_URL?.trim();
  const webhookSecret = process.env.OPENWA_WEBHOOK_SECRET?.trim();
  // OpenWA takes a webhook's secret of 16 characters at least.
  if (!baseUrl || !apiKey || !webhookUrl || !webhookSecret || webhookSecret.length < 16) return null;
  return { baseUrl, apiKey, webhookUrl, webhookSecret };
}

/** The sessions of the platform's OpenWA (make, start, read, QR, webhook, unlink), or null where it is not configured. */
export function webSessions():
  (ReturnType<typeof openWaSessions> & { webhookUrl: string; webhookSecret: string }) | null {
  const platform = openWaPlatform();
  if (!platform) return null;
  return {
    ...openWaSessions({ baseUrl: platform.baseUrl, apiKey: platform.apiKey }),
    webhookUrl: platform.webhookUrl,
    webhookSecret: platform.webhookSecret,
  };
}

/** The sender of one session of the platform's OpenWA (a firm's number, or OneJur's own), or null with none. */
export function webSender(sessionId: string): WhatsAppProvider | null {
  const platform = openWaPlatform();
  return platform ? new OpenWaProvider({ baseUrl: platform.baseUrl, apiKey: platform.apiKey, sessionId }) : null;
}
