/**
 * The public code of an issued document (parity CA-058, CA-059): what is printed on it and typed at /verificar. Twelve
 * characters of an alphabet with nothing that reads as something else on paper (no 0 or O, no 1, I or L), which
 * leaves about 7.9e17 codes: one cannot be guessed, and one typed wrong finds nothing. Depends on nothing but the Web
 * Crypto every runtime has, so the page where a person types a code uses it in the browser.
 */

export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 12;

const CODE = /^[A-HJKMNP-Z2-9]{12}$/u;

/** A new code, drawn without bias: a byte past the last whole round of the alphabet is drawn again. */
export function newVerifyCode(random: (bytes: Uint8Array) => Uint8Array = (b) => crypto.getRandomValues(b)): string {
  const limit = 256 - (256 % CODE_ALPHABET.length);
  let code = "";
  while (code.length < CODE_LENGTH) {
    for (const byte of random(new Uint8Array(CODE_LENGTH * 2))) {
      if (byte < limit && code.length < CODE_LENGTH) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
    }
  }
  return code;
}

/** What a person typed, as a code: letters and digits only, upper case. Null when it cannot be one. */
export function normalizeVerifyCode(input: string | null | undefined): string | null {
  const code = (input ?? "").replace(/[^A-Za-z0-9]/gu, "").toUpperCase();
  return CODE.test(code) ? code : null;
}

/** The code as it is printed: `ABCD-EFGH-JKMN`. */
export const formatVerifyCode = (code: string): string => (code.match(/.{1,4}/gu) ?? [code]).join("-");

/** Where a code is checked. */
export const verifyUrlFor = (origin: string, code: string): string =>
  `${origin.replace(/\/+$/u, "")}/verificar/${code}`;
