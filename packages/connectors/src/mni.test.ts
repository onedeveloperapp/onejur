// What the MNI's door must do (the owner, 2026-12-15, D53), with no key and no database: it takes only the fields of
// its two kinds, the general seal keeps refusing them, the app seals and cannot open, only the browser opens and only
// for a batch, a seal moved to another firm or connection does not open, and a PFX is read with its password, an old
// format said as such.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { generateCourtKeyPair, parseCourtKeyring, type CourtKeyring } from "./court.ts";
import { parseKeyring } from "./crypto.ts";
import { FakeVaultStore } from "./fake.ts";
import { checkMniCredential, MniDoor, readPfx, type MniCredential, type MniOpenAnswer, type MniStore } from "./mni.ts";
import { TEST_PFX, TEST_PFX_OLD, TEST_PFX_PASSWORD } from "./mni.fixture.ts";
import type { CourtEnvelope, SealedPlace, StoreAnswer } from "./types.ts";
import { checkPayload, Vault } from "./vault.ts";

const ring = (raw: string): CourtKeyring => {
  const parsed = parseCourtKeyring(raw);
  if (!parsed.ok) throw new Error(parsed.detail);
  return parsed.keyring;
};
const PAIR = generateCourtKeyPair();
const PASSWORD: MniCredential = {
  kind: "password",
  manifestante: "11222333000181",
  senha_manifestante: "s3nh@-de-ensaio",
};
const CERTIFICATE: MniCredential = {
  kind: "certificate",
  certificado_pfx: TEST_PFX,
  senha_certificado: TEST_PFX_PASSWORD,
};

/** The store in memory: one seal per connection, each opening kept with its batch. */
class MemoryMniStore implements MniStore {
  readonly seals = new Map<string, { orgId: string; envelope: CourtEnvelope; expiresAt: string | null }>();
  readonly uses: { id: string; connectionId: string; batchId: string; status: string; error: string | null }[] = [];

  async storeMni(input: {
    place: SealedPlace;
    envelope: CourtEnvelope;
    expiresAt: string | null;
  }): Promise<StoreAnswer> {
    const replaced = this.seals.has(input.place.connectionId);
    this.seals.set(input.place.connectionId, {
      orgId: input.place.orgId,
      envelope: input.envelope,
      expiresAt: input.expiresAt,
    });
    return { ok: true, code: replaced ? "replaced" : "stored" };
  }

  async openMni(place: SealedPlace, batchId: string): Promise<MniOpenAnswer> {
    const seal = this.seals.get(place.connectionId);
    if (!seal || seal.orgId !== place.orgId) return { ok: false, code: "not_found" };
    const id = randomUUID();
    this.uses.push({ id, connectionId: place.connectionId, batchId, status: "opened", error: null });
    return { ok: true, useId: id, envelope: seal.envelope };
  }

  async finishUse(_place: SealedPlace, useId: string, ok: boolean, _count?: number | null, errorCode?: string | null) {
    const use = this.uses.find((item) => item.id === useId);
    if (use) {
      use.status = ok ? "done" : "failed";
      use.error = errorCode ?? null;
    }
  }
}

function setup() {
  const store = new MemoryMniStore();
  const app = new MniDoor(store, { courtPublic: ring(`1:${PAIR.publicKey}`) });
  const browser = new MniDoor(store, { courtPrivate: ring(`1:${PAIR.privateKey}`) });
  return { store, app, browser, place: { orgId: "firm-a", connectionId: randomUUID() } };
}

test("the door takes exactly the fields of its two kinds", () => {
  assert.equal(checkMniCredential(PASSWORD), null);
  assert.equal(checkMniCredential(CERTIFICATE), null);
  assert.equal(checkMniCredential({ ...PASSWORD, login: "x" }), "mni_fields");
  assert.equal(checkMniCredential({ kind: "token", token: "x" }), "mni_kind");
  assert.equal(checkMniCredential({ ...PASSWORD, manifestante: "  " }), "mni_invalid");
  assert.equal(checkMniCredential({ ...PASSWORD, senha_manifestante: "a\nb" }), "mni_invalid");
  assert.equal(checkMniCredential({ ...CERTIFICATE, certificado_pfx: "not base64!" }), "certificate_invalid");
  assert.equal(
    checkMniCredential({ ...CERTIFICATE, certificado_pfx: randomBytes(12_001).toString("base64") }),
    "certificate_too_large",
  );
  assert.equal(checkMniCredential({ ...CERTIFICATE, senha_certificado: "" }), "certificate_password");
});

test("the general seal of the vault keeps refusing the MNI's fields", async () => {
  assert.equal(checkPayload({ manifestante: "x", senha_manifestante: "y" }), "credential_field");
  assert.equal(checkPayload({ certificado_pfx: TEST_PFX, senha_certificado: "y" }), "credential_field");
  const keyring = parseKeyring(`1:${randomBytes(32).toString("base64")}`);
  if (!keyring.ok) throw new Error(keyring.detail);
  const store = new FakeVaultStore();
  const vault = new Vault(store, keyring.keyring);
  const connectionId = store.begin("firm-a", "mni.tjgo", null);
  const sealed = await vault.seal(
    { orgId: "firm-a", connectionId },
    { manifestante: "11222333000181", senha_manifestante: "x" },
  );
  assert.deepEqual(sealed, { kind: "refused", code: "credential_field" });
});

test("the app seals and cannot open; the browser opens for a batch, and the use is kept", async () => {
  const { store, app, browser, place } = setup();
  assert.deepEqual(await app.seal(place, PASSWORD, { expiresAt: null, metadata: { kind: "manifestante" } }), {
    kind: "sealed",
    replaced: false,
  });
  const batch = randomUUID();
  assert.deepEqual(await app.open(place, batch), { kind: "refused", code: "no_keys" });
  const opened = await browser.open(place, batch);
  assert.equal(opened.kind, "opened");
  if (opened.kind !== "opened") return;
  assert.deepEqual(opened.credential, PASSWORD);
  assert.equal(store.uses.length, 1);
  assert.equal(store.uses[0]?.batchId, batch);
  await browser.finish(place, opened.useId, true, 2, null);
  assert.equal(store.uses[0]?.status, "done");
  assert.deepEqual(await browser.open(place, "not-a-batch"), { kind: "refused", code: "invalid_use" });
});

test("the browser cannot seal, and a seal moved to another place does not open", async () => {
  const { store, app, browser, place } = setup();
  assert.deepEqual(await browser.seal(place, PASSWORD, { expiresAt: null, metadata: {} }), {
    kind: "refused",
    code: "no_keys",
  });
  await app.seal(place, CERTIFICATE, { expiresAt: "2126-11-21T20:36:50.000Z", metadata: { kind: "certificado" } });
  const other = { orgId: "firm-a", connectionId: randomUUID() };
  store.seals.set(other.connectionId, store.seals.get(place.connectionId)!);
  assert.deepEqual(await browser.open(other, randomUUID()), { kind: "refused", code: "seal_broken" });
  assert.equal(store.uses.at(-1)?.status, "failed");
  assert.equal(store.uses.at(-1)?.error, "seal_broken");
  const opened = await browser.open(place, randomUUID());
  assert.equal(opened.kind === "opened" && opened.credential.kind, "certificate");
});

test("a key the browser no longer holds is said as retired", async () => {
  const { store, app, place } = setup();
  await app.seal(place, PASSWORD, { expiresAt: null, metadata: {} });
  const newer = generateCourtKeyPair();
  const browser = new MniDoor(store, { courtPrivate: ring(`2:${newer.privateKey}`) });
  assert.deepEqual(await browser.open(place, randomUUID()), { kind: "refused", code: "key_retired" });
});

test("a PFX is read with its password; a wrong one and the old format are said as such", () => {
  const read = readPfx(TEST_PFX, TEST_PFX_PASSWORD);
  assert.equal(read.ok, true);
  assert.match(
    read.ok ? read.certificatePem : "",
    /^-----BEGIN CERTIFICATE-----\n[A-Za-z0-9+/=\n]+-----END CERTIFICATE-----\n$/u,
  );
  assert.deepEqual(readPfx(TEST_PFX, "errada"), { ok: false, code: "certificate_password" });
  assert.deepEqual(readPfx(TEST_PFX_OLD, TEST_PFX_PASSWORD), { ok: false, code: "certificate_old_format" });
  assert.deepEqual(readPfx(Buffer.from("not a pfx at all").toString("base64"), "x"), {
    ok: false,
    code: "certificate_invalid",
  });
});
