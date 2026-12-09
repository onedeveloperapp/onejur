// The object store of this process (rule 3; measure 18): Supabase Storage over its REST API, with the project's secret
// key, which this module alone reads and never hands out. Only the app (to sign the addresses a person's browser uses)
// and the worker (to measure and remove) call it. With no address or key the store refuses every call: a job dies and
// alerts the operator, a screen says it could not reach the files; it never pretends to keep bytes.
import { SupabaseObjectStore } from "@onejuri/storage/providers/supabase";
import type { ObjectStore, StoreCode, StoreResult } from "@onejuri/storage";
import { PermanentError } from "./worker/types.ts";

/** The bucket of every file of a firm (migration 0009). */
export const FIRM_FILES = "firm-files";

const refused = async (): Promise<StoreResult<never>> => ({ ok: false, code: "refused" });

/** A store with no configuration: every call is refused. */
const missing = (bucket: string): ObjectStore => ({
  bucket,
  signUpload: refused,
  signDownload: refused,
  info: refused,
  read: refused,
  remove: refused,
});

let replaced: ((bucket: string) => ObjectStore) | null = null;
const stores = new Map<string, ObjectStore>();

export function objectStore(bucket: string = FIRM_FILES): ObjectStore {
  if (replaced) return replaced(bucket);
  const known = stores.get(bucket);
  if (known) return known;
  const url = process.env.SUPABASE_URL?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  const store = url && secretKey ? new SupabaseObjectStore({ url, secretKey, bucket }) : missing(bucket);
  stores.set(bucket, store);
  return store;
}

/** Only the seam tests replace the store (with @onejuri/storage's FakeObjectStore); null goes back to the environment's. */
export function replaceObjectStore(next: ((bucket: string) => ObjectStore) | null): void {
  replaced = next;
  stores.clear();
}

/** A store's failure as the worker treats it: a refusal (a wrong key, a path the platform never writes) dies at once. */
export function storeFailure(code: StoreCode): Error {
  if (code === "refused" || code === "invalid_path") return new PermanentError(`storage_${code}`);
  return Object.assign(new Error(`storage_${code}`), { code: `storage_${code}` });
}
