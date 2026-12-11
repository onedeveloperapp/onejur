/**
 * What OneJur writes in a subscription's `externalReference`, so the webhook says whose it is: the firm and the plan,
 * packed in under 100 characters (the provider refuses more). Anything else, a reference typed in the provider's
 * panel included, reads as null and is not OneJur's.
 */
const PREFIX = "onejur";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const KEY = /^[a-z0-9_]{1,40}$/u;

export interface Reference {
  firmId: string;
  planKey: string;
}

export function packReference(reference: Reference): string {
  if (!UUID.test(reference.firmId) || !KEY.test(reference.planKey)) throw new Error("reference_invalid");
  return `${PREFIX}:${reference.firmId}:${reference.planKey}`;
}

export function readReference(value: string | null | undefined): Reference | null {
  const parts = (value ?? "").split(":");
  if (parts.length !== 3 || parts[0] !== PREFIX) return null;
  const [, firmId, planKey] = parts as [string, string, string];
  return UUID.test(firmId) && KEY.test(planKey) ? { firmId, planKey } : null;
}
