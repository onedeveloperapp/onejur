/**
 * What any store of objects does for the platform (rule 3): one bucket, its objects named by a path the database
 * chose. The bytes of a person's file never pass through the app: the browser sends them to a signed address, and
 * opens them through another, short-lived one.
 */

/**
 * Why a call did not do what it was asked, as a code, never the provider's words:
 *
 * - `not_found`: no object at the path;
 * - `exists`: an object is already at the path (a signed upload never replaces one);
 * - `too_large`: the bucket's limit refused the bytes;
 * - `expired`: the signed address is past its time;
 * - `invalid_path`: the path is not one the platform writes;
 * - `refused`: the provider refused the call itself (a wrong key, a bucket that does not exist): trying again changes
 *   nothing, and it is never read as `not_found`;
 * - `unavailable`: no answer, or the provider failed: the same call may go again.
 */
export type StoreCode = "not_found" | "exists" | "too_large" | "expired" | "invalid_path" | "refused" | "unavailable";

export type StoreResult<T extends object = object> = ({ ok: true } & T) | { ok: false; code: StoreCode };

export interface ObjectInfo {
  bytes: number;
  contentType: string | null;
}

/**
 * How long a signed upload address lives, in seconds. Supabase fixes it at two hours; whatever reserves a path must
 * outlive it, or bytes could arrive after the reservation was forgotten.
 */
export const UPLOAD_ADDRESS_SECONDS = 2 * 60 * 60;

/**
 * What reads, writes and removes objects: the worker's side, which measures what arrived, keeps what it makes itself
 * (the firm's paper copied from its letterhead) and removes what no row keeps. It never signs an address for a
 * browser, so the Storage S3 key, which reaches the files alone, is enough (never the project's secret key:
 * docs/medidas-f0.md, measure 18).
 */
export interface ObjectReader {
  readonly bucket: string;
  /** The size and the declared type of an object, without reading it. */
  info(path: string, signal?: AbortSignal): Promise<StoreResult<ObjectInfo>>;
  /** The object's bytes. */
  read(path: string, signal?: AbortSignal): Promise<StoreResult<{ bytes: Uint8Array }>>;
  /**
   * Keeps bytes the worker made at a path a row of the database reserved. It never replaces an object: a path in use
   * is `exists`.
   */
  write(path: string, bytes: Uint8Array, contentType: string, signal?: AbortSignal): Promise<StoreResult>;
  /** Removes the objects; a path with no object is not an error. Says which paths had one. */
  remove(paths: readonly string[], signal?: AbortSignal): Promise<StoreResult<{ removed: string[] }>>;
}

/** The app's side as well: the addresses a person's browser sends the bytes to and opens them through. */
export interface ObjectStore extends ObjectReader {
  /** An address the browser PUTs the bytes to, with no key. It never replaces an object: a path in use is `exists`. */
  signUpload(path: string, signal?: AbortSignal): Promise<StoreResult<{ url: string }>>;
  /** An address that opens the object for `seconds`, saved under `downloadName` when one is given. */
  signDownload(
    path: string,
    seconds: number,
    downloadName?: string,
    signal?: AbortSignal,
  ): Promise<StoreResult<{ url: string }>>;
}

/** A path the platform writes: segments of letters, digits, dots, dashes and underscores, never `.` or `..`. */
export function validPath(path: string): boolean {
  if (path.length === 0 || path.length > 512) return false;
  return path.split("/").every((segment) => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/u.test(segment) && !/^\.+$/u.test(segment));
}
