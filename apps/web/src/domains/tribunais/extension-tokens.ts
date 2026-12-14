// The extension's link code and token (parity TB-098): what the lawyer types and what the extension holds, each kept by
// OneJur as its SHA-256 alone. Pure.
import { createHash, randomBytes } from "node:crypto";

export const hashOf = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");
export const mintToken = (): string => `onex_${randomBytes(32).toString("base64url")}`;

/** The code a lawyer types in their extension's panel: seven letters no person misreads. */
export function mintLinkCode(): string {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return [...randomBytes(7)].map((byte) => letters[byte % letters.length]).join("");
}
