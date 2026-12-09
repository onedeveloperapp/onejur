import { createHash, createHmac } from "node:crypto";

/**
 * AWS Signature Version 4, the signature every S3 endpoint asks (Supabase Storage's S3 protocol, and the bucket outside
 * the vendor in F9), with no SDK: the canonical request, the string to sign and the derived key, as AWS specifies them.
 * Proved against AWS's own published examples in contract.test.ts.
 */

export interface SigningKeys {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  service: string;
}

/** The SHA-256 of nothing, the payload hash of a request with no body. */
export const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

export const sha256Hex = (data: string | Uint8Array): string => createHash("sha256").update(data).digest("hex");

const hmac = (key: string | Buffer, data: string): Buffer => createHmac("sha256", key).update(data).digest();

/** RFC 3986, as SigV4 encodes: every byte but the unreserved characters. */
export const encodeRfc3986 = (value: string): string =>
  encodeURIComponent(value).replace(/[!'()*]/gu, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

/** The instant as SigV4 writes it: 20130524T000000Z. */
export const amzDate = (date: Date): string =>
  date
    .toISOString()
    .replace(/[-:]/gu, "")
    .replace(/\.\d{3}/u, "");

export interface SignInput {
  method: string;
  /** The request's address; its path is signed as it is (already encoded), S3's rule. */
  url: URL;
  /** Every header to sign, `host` and `x-amz-date` included, by any case. */
  headers: Record<string, string>;
  /** The hex SHA-256 of the body (EMPTY_SHA256 for none). */
  payloadHash: string;
  keys: SigningKeys;
}

/** The value of the Authorization header for a request whose headers already carry `x-amz-date`. */
export function authorization({ method, url, headers, payloadHash, keys }: SignInput): string {
  const lower = Object.entries(headers).map(([name, value]) => [
    name.toLowerCase(),
    value.trim().replace(/\s+/gu, " "),
  ]);
  lower.sort(([a], [b]) => ((a ?? "") < (b ?? "") ? -1 : 1));
  const signedHeaders = lower.map(([name]) => name).join(";");
  const stamp = lower.find(([name]) => name === "x-amz-date")?.[1];
  if (!stamp || !/^\d{8}T\d{6}Z$/u.test(stamp)) throw new Error("sigv4_date_missing");
  const query = [...url.searchParams.entries()]
    .map(([name, value]) => [encodeRfc3986(name), encodeRfc3986(value)] as const)
    .sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : 1) : a < b ? -1 : 1))
    .map(([name, value]) => `${name}=${value}`)
    .join("&");
  const canonical = [
    method.toUpperCase(),
    url.pathname || "/",
    query,
    lower.map(([name, value]) => `${name}:${value}\n`).join(""),
    signedHeaders,
    payloadHash,
  ].join("\n");
  const day = stamp.slice(0, 8);
  const scope = `${day}/${keys.region}/${keys.service}/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", stamp, scope, sha256Hex(canonical)].join("\n");
  const key = hmac(hmac(hmac(hmac(`AWS4${keys.secretAccessKey}`, day), keys.region), keys.service), "aws4_request");
  const signature = createHmac("sha256", key).update(toSign).digest("hex");
  return `AWS4-HMAC-SHA256 Credential=${keys.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
}
