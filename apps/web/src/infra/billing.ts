// The provider of OneJur's own subscription (rule 3; D6): Asaas with ASAAS_API_KEY (ASAAS_BASE_URL, the sandbox unless
// it says otherwise), or, on a machine that sets BILLING_FAKE=1, the provider in memory, which also plays the provider's
// side for a rehearsal (a payment simulated arrives as its webhook would). With neither, every call is refused and no
// subscription starts: nothing pretends to charge. A subscription keeps the provider it was made with, so a command on
// it asks that one (providerFor). This module alone reads the keys and never hands them out.
import { AsaasBilling, FakeBilling, type BillingProvider, type BillingResult } from "@onejur/billing";

type Name = BillingProvider["name"];

const env = (name: string): string | undefined => process.env[name]?.trim() || undefined;

const refused = async (): Promise<BillingResult<never>> => ({ ok: false, code: "refused", detail: "not_configured" });

/** A provider with no key: every call is refused. */
const missing = (name: Name): BillingProvider => ({
  name,
  ensureCustomer: refused,
  startSubscription: refused,
  openCharge: refused,
  pixCode: refused,
  changeValue: refused,
  endOn: refused,
  cancel: refused,
  pixAvailable: async () => false,
});

const shared = globalThis as typeof globalThis & { __onejurFakeBilling?: FakeBilling };
let asaas: BillingProvider | null = null;

/** The provider in memory, one per process (kept across the dev server's reloads), or null where it is not allowed. */
export function fakeBilling(): FakeBilling | null {
  if (env("BILLING_FAKE") !== "1") return null;
  shared.__onejurFakeBilling ??= new FakeBilling();
  return shared.__onejurFakeBilling;
}

/** The provider a new subscription starts with: Asaas when its key is set, else the one in memory where allowed. */
export function billing(): BillingProvider {
  if (env("ASAAS_API_KEY")) return providerFor("asaas");
  return fakeBilling() ?? missing("asaas");
}

/** The provider a subscription was made with. */
export function providerFor(name: string): BillingProvider {
  if (name === "fake") return fakeBilling() ?? missing("fake");
  const apiKey = env("ASAAS_API_KEY");
  if (!apiKey) return missing("asaas");
  asaas ??= new AsaasBilling({ apiKey, baseUrl: env("ASAAS_BASE_URL") });
  return asaas;
}

/** The token the provider's webhook carries (ASAAS_WEBHOOK_TOKEN); unset, every delivery is refused. */
export const webhookToken = (): string | undefined => env("ASAAS_WEBHOOK_TOKEN");
