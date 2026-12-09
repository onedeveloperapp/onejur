import { codeOfAnswer, NO_ANSWER } from "@onejuri/storage/answers";
import type { StoreResult } from "@onejuri/storage/types";

/**
 * What the browser does with a signed upload address: one PUT of the bytes, with no key and no library of the
 * provider. The answer is a code, as every call of the store.
 */
export async function putSigned(
  url: string,
  body: Blob | Uint8Array,
  contentType: string,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<StoreResult> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "PUT",
      headers: { "content-type": contentType || "application/octet-stream", "x-upsert": "false" },
      body: body as RequestInit["body"],
      signal,
    });
  } catch {
    return { ok: false, code: NO_ANSWER };
  }
  if (response.ok) return { ok: true };
  const answer = await response.json().catch(() => null);
  return { ok: false, code: codeOfAnswer(response.status, answer) };
}
