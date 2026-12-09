import type { StoreCode } from "@onejuri/storage/types";

/**
 * The code of a failed answer of Supabase Storage (measure 18, docs/medidas-f0.md). Its errors come as HTTP 400 with
 * the real state in the body: `{ statusCode: "404", error, message, code: "NoSuchKey" }`. The body's `code` is read
 * first; a key the project does not know answers `NoSuchBucket` (404 too), which is `refused`, never `not_found`; a
 * signed address whose token was changed, or used for another path, is `refused` too.
 */
export function codeOfAnswer(status: number, body: unknown): StoreCode {
  const fields = (body && typeof body === "object" ? body : {}) as { code?: unknown; statusCode?: unknown };
  const code = typeof fields.code === "string" ? fields.code : "";
  const inner =
    typeof fields.statusCode === "string" || typeof fields.statusCode === "number" ? Number(fields.statusCode) : status;
  if (code === "NoSuchKey") return "not_found";
  if (code === "KeyAlreadyExists" || code === "Duplicate") return "exists";
  if (code === "EntityTooLarge" || code === "InvalidUploadSize") return "too_large";
  // A signed address past its time: `InvalidJWT` with "\"exp\" claim timestamp check failed" (measured).
  if (code === "InvalidJWT" && /\bexp\b|expired/iu.test(String((body as { message?: unknown })?.message ?? "")))
    return "expired";
  if (["NoSuchBucket", "InvalidJWT", "InvalidSignature", "AccessDenied", "InvalidKey"].includes(code)) return "refused";
  if (status >= 500 || status === 429 || inner >= 500 || inner === 429) return "unavailable";
  if (inner === 404) return "not_found";
  if (inner === 409) return "exists";
  if (inner === 413) return "too_large";
  return "refused";
}

/** A call that never got an answer: tried again later. */
export const NO_ANSWER: StoreCode = "unavailable";
