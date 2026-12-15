// The objects of this process (rule 3; measure 18), with the least credential each side needs:
// - the app signs the addresses a person's browser uses, through Supabase Storage's REST API with the project's
//   secret key (SUPABASE_SECRET_KEY), which only the app holds: objectStore();
// - the worker reads what arrived and removes what no row keeps, over the S3 protocol with Storage's S3 access key
//   (STORAGE_S3_KEY_ID and STORAGE_S3_SECRET), which reaches the files alone: objectReader(). The worker never holds the
//   secret key, which never sits beside the AI's tasks (docs/PLANO.md 4.5).
// - the bucket outside the vendor (docs/PLANO.md 4.8, D46) is the copies' process's, with its own S3 key
//   (BACKUP_S3_KEY_ID and BACKUP_S3_SECRET, in copias.env alone), which writes, lists and removes: backupStore(); the
//   app only signs an address that opens a copy for an hour, with a key that reads (BACKUP_S3_READ_KEY_ID and
//   BACKUP_S3_READ_SECRET): backupLinks(). Both name the endpoint, the region and the bucket (BACKUP_S3_ENDPOINT,
//   BACKUP_S3_REGION, BACKUP_S3_BUCKET).
// This module alone reads those keys and never hands them out. With no key, every call is refused: a job dies and
// alerts the operator, a screen says it could not reach the files; nothing pretends to keep bytes.
import type { BackupStore, ObjectReader, ObjectStore, StoreCode, StoreResult } from "@onejur/storage";
import { S3BackupStore, S3ObjectReader } from "@onejur/storage/providers/s3";
import { SupabaseObjectStore } from "@onejur/storage/providers/supabase";
import { PermanentError } from "./worker/types.ts";

/** The bucket of every file of a firm (migration 0009). */
export const FIRM_FILES = "firm-files";

const refused = async (): Promise<StoreResult<never>> => ({ ok: false, code: "refused" });

/** A store with no key: every call is refused. */
const missing = (bucket: string): ObjectStore => ({
  bucket,
  signUpload: refused,
  signDownload: refused,
  info: refused,
  read: refused,
  write: refused,
  remove: refused,
});

let replaced: ((bucket: string) => ObjectStore) | null = null;
const stores = new Map<string, ObjectStore>();
const readers = new Map<string, ObjectReader>();

const env = (name: string): string | undefined => process.env[name]?.trim() || undefined;

/** The app's store, which signs: the REST API with the secret key. */
export function objectStore(bucket: string = FIRM_FILES): ObjectStore {
  if (replaced) return replaced(bucket);
  const known = stores.get(bucket);
  if (known) return known;
  const url = env("SUPABASE_URL");
  const secretKey = env("SUPABASE_SECRET_KEY");
  const store = url && secretKey ? new SupabaseObjectStore({ url, secretKey, bucket }) : missing(bucket);
  stores.set(bucket, store);
  return store;
}

/**
 * Supabase's S3 endpoint for a project's address: https://<ref>.supabase.co becomes
 * https://<ref>.storage.supabase.co/storage/v1/s3 (its documentation asks the storage host, path-style).
 */
export function s3Endpoint(supabaseUrl: string): string | null {
  const match = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/u.exec(supabaseUrl);
  return match ? `https://${match[1]}.storage.supabase.co/storage/v1/s3` : null;
}

/**
 * The worker's reader: Storage's S3 key when it is set (the region the project's, São Paulo unless
 * STORAGE_S3_REGION says otherwise); else the app's store, on a machine that holds the secret key.
 */
export function objectReader(bucket: string = FIRM_FILES): ObjectReader {
  if (replaced) return replaced(bucket);
  const known = readers.get(bucket);
  if (known) return known;
  const keyId = env("STORAGE_S3_KEY_ID");
  const secret = env("STORAGE_S3_SECRET");
  const endpoint = env("STORAGE_S3_ENDPOINT") ?? s3Endpoint(env("SUPABASE_URL") ?? "");
  const reader =
    keyId && secret && endpoint
      ? new S3ObjectReader({
          endpoint,
          region: env("STORAGE_S3_REGION") ?? "sa-east-1",
          accessKeyId: keyId,
          secretAccessKey: secret,
          bucket,
        })
      : objectStore(bucket);
  readers.set(bucket, reader);
  return reader;
}

/** The bucket outside the vendor with no key (or no address): every call is refused, nothing is kept. */
const noBackup = (bucket: string): BackupStore => ({
  bucket,
  info: refused,
  read: refused,
  write: refused,
  remove: refused,
  writeStream: refused,
  list: refused,
  readStream: refused,
  signDownload: refused,
});

let replacedBackup: (() => BackupStore) | null = null;
const backups = new Map<string, BackupStore>();

function backupWith(keyName: string, secretName: string): BackupStore {
  if (replacedBackup) return replacedBackup();
  const known = backups.get(keyName);
  if (known) return known;
  const endpoint = env("BACKUP_S3_ENDPOINT");
  const bucket = env("BACKUP_S3_BUCKET") ?? "";
  const keyId = env(keyName);
  const secret = env(secretName);
  // Never Cloudflare's (D46; CLAUDE.md, platform decisions).
  const allowed = endpoint && /^https:\/\//u.test(endpoint) && !/cloudflare|r2\.dev/iu.test(endpoint);
  const store =
    allowed && bucket && keyId && secret
      ? new S3BackupStore({
          endpoint,
          region: env("BACKUP_S3_REGION") ?? "sa-east-1",
          accessKeyId: keyId,
          secretAccessKey: secret,
          bucket,
        })
      : noBackup(bucket);
  backups.set(keyName, store);
  return store;
}

/** The copies' process's bucket outside the vendor: writes, lists, reads and removes (copias.env alone). */
export function backupStore(): BackupStore {
  return backupWith("BACKUP_S3_KEY_ID", "BACKUP_S3_SECRET");
}

/** The app's side of the same bucket: it only signs, with a key that reads, the address that opens one copy. */
export function backupLinks(): Pick<BackupStore, "signDownload"> {
  return backupWith("BACKUP_S3_READ_KEY_ID", "BACKUP_S3_READ_SECRET");
}

/** Only the seam tests replace the bucket outside (with a FakeObjectStore); null goes back to the environment's. */
export function replaceBackupStore(next: (() => BackupStore) | null): void {
  replacedBackup = next;
  backups.clear();
}

/** Only the seam tests replace the store (with @onejur/storage's FakeObjectStore); null goes back to the environment's. */
export function replaceObjectStore(next: ((bucket: string) => ObjectStore) | null): void {
  replaced = next;
  stores.clear();
  readers.clear();
}

/** A store's failure as the worker treats it: a refusal (a wrong key, a path the platform never writes) dies at once. */
export function storeFailure(code: StoreCode): Error {
  if (code === "refused" || code === "invalid_path") return new PermanentError(`storage_${code}`);
  return Object.assign(new Error(`storage_${code}`), { code: `storage_${code}` });
}
