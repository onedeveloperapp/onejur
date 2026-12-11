// The seal of a lawyer's court login (custody 2; parity ID-060; docs/PLANO.md 4.5, the browser lane): the app seals
// with a public key (COURT_LOGIN_PUBLIC_KEYS), and only OneJur's browser process holds the private keys that open it
// (COURT_LOGIN_KEYS). The vault of VAULT_KEYS is symmetric, and whoever seals with it can also open; here the app that
// takes the login from the lawyer cannot read it back. An X25519 exchange with a key made for each seal, HKDF-SHA256,
// then AES-256-GCM with the place as authenticated data, so a seal moved to another firm, connection or batch does
// not open. A private key taken out ends the logins it opened: they are never resealed.
import {
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  type KeyObject,
} from "node:crypto";
import { VaultOpenError } from "@onejur/connectors/crypto";
import type { CourtEnvelope, SealedPlace } from "@onejur/connectors/types";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const RAW_BYTES = 32;
// The DER heads of an X25519 key (RFC 8410): what turns its 32 raw bytes into a key Node takes.
const SPKI_HEAD = Buffer.from("302a300506032b656e032100", "hex");
const PKCS8_HEAD = Buffer.from("302e020100300506032b656e04220420", "hex");

const publicKeyOf = (raw: Buffer): KeyObject =>
  createPublicKey({ key: Buffer.concat([SPKI_HEAD, raw]), format: "der", type: "spki" });
const privateKeyOf = (raw: Buffer): KeyObject =>
  createPrivateKey({ key: Buffer.concat([PKCS8_HEAD, raw]), format: "der", type: "pkcs8" });
const rawOf = (key: KeyObject, type: "spki" | "pkcs8"): Buffer =>
  key.export({ format: "der", type }).subarray(-RAW_BYTES);

/** The keys of one side: the version that seals (the newest) and every version listed. */
export interface CourtKeyring {
  current: number;
  keys: ReadonlyMap<number, Buffer>;
}

export type CourtKeyringResult =
  { ok: true; keyring: CourtKeyring } | { ok: false; problem: "not_configured" | "malformed"; detail: string };

/**
 * Reads COURT_LOGIN_PUBLIC_KEYS or COURT_LOGIN_KEYS: `2:<base64 of 32 bytes>,1:<base64 of 32 bytes>`, the raw X25519
 * keys. Anything malformed refuses the whole keyring; the detail never carries a key.
 */
export function parseCourtKeyring(raw: string | null | undefined): CourtKeyringResult {
  const text = (raw ?? "").trim();
  if (!text) return { ok: false, problem: "not_configured", detail: "the court keys are not set" };
  const keys = new Map<number, Buffer>();
  for (const entry of text.split(",")) {
    const match = /^\s*(\d{1,4}):([A-Za-z0-9+/]+={0,2})\s*$/u.exec(entry);
    if (!match) return { ok: false, problem: "malformed", detail: "each key is version:base64" };
    const version = Number(match[1]);
    const key = Buffer.from(match[2]!, "base64");
    if (version < 1) return { ok: false, problem: "malformed", detail: "versions start at 1" };
    if (key.length !== RAW_BYTES) return { ok: false, problem: "malformed", detail: `key ${version} is not 32 bytes` };
    if (keys.has(version)) return { ok: false, problem: "malformed", detail: `key ${version} is listed twice` };
    keys.set(version, key);
  }
  return { ok: true, keyring: { current: Math.max(...keys.keys()), keys } };
}

/** A new pair for the two keyrings, base64 of the raw keys: the public half to the app, the private to the browser. */
export function generateCourtKeyPair(): { publicKey: string; privateKey: string } {
  const pair = generateKeyPairSync("x25519");
  return {
    publicKey: rawOf(pair.publicKey, "spki").toString("base64"),
    privateKey: rawOf(pair.privateKey, "pkcs8").toString("base64"),
  };
}

/** The public half of a private key, base64: how the browser's keys are checked against the app's. */
export function courtPublicOf(privateKey: string): string {
  return rawOf(createPublicKey(privateKeyOf(Buffer.from(privateKey, "base64"))), "spki").toString("base64");
}

/** What binds a seal to its place, and a batch's code to its batch. */
const placeOf = (where: SealedPlace, subject: string | null): Buffer =>
  Buffer.from(`onejur-court/v1/${where.orgId}/${where.connectionId}${subject ? `/${subject}` : ""}`, "utf8");

function keyFor(shared: Buffer, ephemeral: Buffer, recipient: Buffer): Buffer {
  return Buffer.from(hkdfSync("sha256", shared, Buffer.concat([ephemeral, recipient]), "onejur-court/v1", 32));
}

/** Seals for the browser with the newest public key; `subject` binds a batch's code to its batch. */
export function sealForCourt(
  keyring: CourtKeyring,
  payload: Record<string, string>,
  where: SealedPlace,
  subject: string | null = null,
): CourtEnvelope {
  const recipient = keyring.keys.get(keyring.current);
  if (!recipient) throw new Error("court: the current key is missing from the keyring");
  const pair = generateKeyPairSync("x25519");
  const ephemeral = rawOf(pair.publicKey, "spki");
  const shared = diffieHellman({ privateKey: pair.privateKey, publicKey: publicKeyOf(recipient) });
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, keyFor(shared, ephemeral, recipient), iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(placeOf(where, subject));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  return {
    keyVersion: keyring.current,
    ephemeralKey: ephemeral.toString("base64"),
    iv: iv.toString("base64"),
    ciphertext: ciphertext.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}

/** Opens a seal with the private key of its version, or throws VaultOpenError. */
export function openFromCourt(
  keyring: CourtKeyring,
  envelope: CourtEnvelope,
  where: SealedPlace,
  subject: string | null = null,
): Record<string, string> {
  const secret = keyring.keys.get(envelope.keyVersion);
  if (!secret) throw new VaultOpenError("unknown_key_version");
  try {
    const mine = privateKeyOf(secret);
    const ephemeral = Buffer.from(envelope.ephemeralKey, "base64");
    const shared = diffieHellman({ privateKey: mine, publicKey: publicKeyOf(ephemeral) });
    const recipient = rawOf(createPublicKey(mine), "spki");
    const decipher = createDecipheriv(
      ALGORITHM,
      keyFor(shared, ephemeral, recipient),
      Buffer.from(envelope.iv, "base64"),
      {
        authTagLength: TAG_BYTES,
      },
    );
    decipher.setAAD(placeOf(where, subject));
    decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
    const text = Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, "base64")), decipher.final()]);
    const payload: unknown = JSON.parse(text.toString("utf8"));
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) throw new VaultOpenError("tampered");
    return payload as Record<string, string>;
  } catch (error) {
    if (error instanceof VaultOpenError) throw error;
    throw new VaultOpenError("tampered");
  }
}
