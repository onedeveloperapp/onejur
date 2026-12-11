// What the vault must do (parity ID-058), with no key and no database: sealing and opening, binding to the place,
// tampering, the refusal of a credential's name, the keyring, rotation, validity, custodies kept out of the general
// read and of the rotation, and the record of every read.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { openSecret, parseKeyring, sealSecret, VaultOpenError, type Keyring } from "./crypto.ts";
import { Custody } from "./custody.ts";
import { FakeVaultStore } from "./fake.ts";
import { checkPayload, hasCredentialKey, isCredentialName, Vault } from "./vault.ts";

const keyOf = () => randomBytes(32).toString("base64");

function keyring(entries: string): Keyring {
  const parsed = parseKeyring(entries);
  if (!parsed.ok) throw new Error(parsed.detail);
  return parsed.keyring;
}

const K1 = keyOf();
const K2 = keyOf();
const TOKEN = "token-de-ensaio-0000";

function setup(ring = keyring(`1:${K1}`), now?: () => number) {
  const store = new FakeVaultStore(now);
  const vault = new Vault(store, ring);
  const id = store.begin("firm-a", "simulador", "conta-1");
  return { store, vault, id, where: { orgId: "firm-a", connectionId: id } };
}

test("a token sealed for an account opens only there, and the store never holds it in the clear", async () => {
  const { store, vault, id, where } = setup();
  assert.deepEqual(await vault.seal(where, { access_token: TOKEN }), { kind: "sealed", replaced: false });
  const held = store.connections.get(id)?.envelope;
  assert.ok(held);
  assert.equal(held.keyVersion, 1);
  assert.ok(!JSON.stringify(held).includes(TOKEN));
  const opened = await vault.open(where, "simulador.send");
  assert.equal(opened.kind, "opened");
  if (opened.kind !== "opened") return;
  assert.deepEqual(opened.payload, { access_token: TOKEN });
  assert.deepEqual(opened.connection, {
    connectionId: id,
    orgId: "firm-a",
    provider: "simulador",
    externalId: "conta-1",
    status: "connected",
    expiresAt: null,
  });
  assert.deepEqual(await vault.seal(where, { access_token: "outro" }), { kind: "sealed", replaced: true });
});

test("work done for one firm never reaches an account of another, even holding its id", async () => {
  const { vault, id, where } = setup();
  await vault.seal(where, { access_token: TOKEN });
  const asOther = { orgId: "firm-b", connectionId: id };
  assert.deepEqual(await vault.open(asOther, "simulador.send"), { kind: "refused", code: "not_found" });
  assert.deepEqual(await vault.seal(asOther, { access_token: "x" }), { kind: "refused", code: "not_found" });
});

test("every seal draws a new nonce, and a sealed token moved elsewhere does not open", () => {
  const ring = keyring(`1:${K1}`);
  const a = sealSecret(ring, { access_token: TOKEN }, { orgId: "firm-a", connectionId: "c1" });
  const b = sealSecret(ring, { access_token: TOKEN }, { orgId: "firm-a", connectionId: "c1" });
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.ciphertext, b.ciphertext);
  assert.throws(() => openSecret(ring, a, { orgId: "firm-a", connectionId: "c2" }), VaultOpenError);
  assert.throws(() => openSecret(ring, a, { orgId: "firm-b", connectionId: "c1" }), VaultOpenError);
  const flipped = Buffer.from(a.ciphertext, "base64");
  flipped[0] = flipped[0]! ^ 1;
  assert.throws(
    () => openSecret(ring, { ...a, ciphertext: flipped.toString("base64") }, { orgId: "firm-a", connectionId: "c1" }),
    (error: unknown) => error instanceof VaultOpenError && error.code === "tampered",
  );
});

test("a lawyer's own credential is refused before anything is sealed, in the token and in what goes with it", async () => {
  const { store, vault, id, where } = setup();
  for (const name of ["senha", "password", "userPassword", "totp_seed", "certificado", "private_key", "chavePrivada"]) {
    assert.deepEqual(await vault.seal(where, { [name]: "x" }), { kind: "refused", code: "credential_field" }, name);
  }
  assert.deepEqual(await vault.seal(where, { access_token: TOKEN }, { metadata: { conta: { pin: "1" } } }), {
    kind: "refused",
    code: "invalid_metadata",
  });
  assert.equal(store.connections.get(id)?.envelope, null);
});

test("credential names follow the database's rule, word by word", () => {
  for (const yes of ["senha", "senha_tribunal", "password", "otp", "2fa", "seed", "cert", "pfx", "p12", "privateKey"])
    assert.equal(isCredentialName(yes), true, yes);
  for (const no of ["access_token", "pinned", "spinner", "certain", "seedling", "app_secret", "refresh_token"])
    assert.equal(isCredentialName(no), false, no);
  assert.equal(hasCredentialKey({ a: [{ b: { senha: "x" } }] }), true);
  assert.equal(hasCredentialKey({ a: [{ b: "senha" }] }), false);
});

test("what a token may be: a few named text fields", () => {
  assert.equal(checkPayload({}), "empty");
  assert.equal(checkPayload({ "Access-Token": "x" }), "invalid_field_name");
  assert.equal(checkPayload({ access_token: "" }), "invalid_value");
  assert.equal(
    checkPayload(Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`f${i}`, "x"]))),
    "too_many_fields",
  );
  assert.equal(checkPayload({ access_token: "x".repeat(16_001) }), "too_large");
  assert.equal(checkPayload({ access_token: TOKEN, app_secret: "y" }), null);
});

test("the keys come from VAULT_KEYS: the highest version seals, anything malformed refuses them all", () => {
  const parsed = parseKeyring(`1:${K1}, 2:${K2}`);
  assert.equal(parsed.ok && parsed.keyring.current, 2);
  assert.deepEqual(parseKeyring(""), { ok: false, problem: "not_configured", detail: "VAULT_KEYS is not set" });
  for (const bad of [`x:${K1}`, `0:${K1}`, `1:${K1},1:${K2}`, `1:${randomBytes(16).toString("base64")}`, K1]) {
    const result = parseKeyring(bad);
    assert.equal(result.ok, false, bad.slice(0, 3));
    if (!result.ok) assert.ok(!result.detail.includes(K1) && !result.detail.includes(K2));
  }
});

test("a rotation reseals every token under the newest key, after which the old key can go", async () => {
  const { store, vault, where } = setup(keyring(`1:${K1}`));
  await vault.seal(where, { access_token: TOKEN });
  const rotated = new Vault(store, keyring(`2:${K2},1:${K1}`));
  assert.deepEqual(await rotated.rewrap(), { rewrapped: 1, skipped: 0, discarded: [] });
  assert.deepEqual(await rotated.rewrap(), { rewrapped: 0, skipped: 0, discarded: [] });
  const onlyNew = new Vault(store, keyring(`2:${K2}`));
  const opened = await onlyNew.open(where, "simulador.send");
  assert.equal(opened.kind === "opened" && opened.payload.access_token, TOKEN);
  assert.equal(
    store.reads.some((r) => r.purpose.startsWith("vault")),
    false,
    "the rotation reads no purpose",
  );
});

test("a token sealed by a key no longer listed does not open, and a rotation discards it so the firm reconnects", async () => {
  const { store, vault, id, where } = setup(keyring(`1:${K1}`));
  await vault.seal(where, { access_token: TOKEN });
  const lost = new Vault(store, keyring(`3:${keyOf()},2:${K2}`));
  assert.deepEqual(await lost.open(where, "simulador.send"), { kind: "refused", code: "unknown_key_version" });
  assert.deepEqual(await lost.rewrap(), {
    rewrapped: 0,
    skipped: 0,
    discarded: [{ connectionId: id, code: "key_lost" }],
  });
  assert.deepEqual(await lost.rewrap(), { rewrapped: 0, skipped: 0, discarded: [] }, "nothing is left pending");
  assert.deepEqual(await lost.open(where, "simulador.send"), { kind: "refused", code: "no_secret" });
});

test("a cut or expired account gives nothing to open, and a token already past its validity is refused", async () => {
  let now = Date.parse("2099-01-01T12:00:00Z");
  const { store, vault, id, where } = setup(keyring(`1:${K1}`), () => now);
  assert.deepEqual(await vault.seal(where, { access_token: TOKEN }, { expiresAt: "2099-01-01T11:00:00Z" }), {
    kind: "refused",
    code: "already_expired",
  });
  await vault.seal(where, { access_token: TOKEN }, { expiresAt: new Date("2099-01-01T13:00:00Z") });
  now = Date.parse("2099-01-01T13:00:01Z");
  assert.deepEqual(await vault.open(where, "simulador.send"), { kind: "refused", code: "expired" });
  assert.equal(store.connections.get(id)?.envelope, null);
  const other = store.begin("firm-a", "simulador", "conta-2");
  await vault.seal({ orgId: "firm-a", connectionId: other }, { access_token: TOKEN });
  store.disconnect(other);
  assert.deepEqual(await vault.open({ orgId: "firm-a", connectionId: other }, "simulador.send"), {
    kind: "refused",
    code: "disconnected",
  });
});

test("every open is recorded with what it was for, and a purpose is a short code", async () => {
  const { store, vault, id, where } = setup();
  await vault.seal(where, { access_token: TOKEN });
  await vault.open(where, "simulador.send");
  assert.deepEqual(await vault.open(where, "Enviar Mensagem"), { kind: "refused", code: "invalid_purpose" });
  assert.deepEqual(store.reads, [{ connectionId: id, purpose: "simulador.send" }]);
});

test("a failure is reported as a code and a success brings the account back", async () => {
  const { store, vault, id, where } = setup();
  await vault.seal(where, { access_token: TOKEN });
  await vault.report(where, false, "token_revoked");
  assert.equal(store.connections.get(id)?.status, "error");
  assert.equal(store.connections.get(id)?.lastError, "token_revoked");
  await vault.report(where, true);
  assert.equal(store.connections.get(id)?.status, "connected");
});

test("a custody is never read by the general read nor resealed by a rotation; its own door opens it in its place", async () => {
  const store = new FakeVaultStore();
  const vault = new Vault(store, keyring(`1:${K1}`));
  const id = store.begin("firm-a", "psc.simulador", "advogada-1", "cloud_signature");
  const where = { orgId: "firm-a", connectionId: id };
  assert.deepEqual(await vault.seal(where, { access_token: TOKEN }), { kind: "refused", code: "custody" });
  const custody = new Custody(store, { vault: keyring(`1:${K1}`) });
  const until = new Date(Date.now() + 3_600_000).toISOString();
  assert.deepEqual(
    await custody.sealCloudSignature({ ...where, ownerId: "lawyer-1" }, { access_token: TOKEN }, until),
    {
      kind: "sealed",
      replaced: false,
    },
  );
  assert.deepEqual(await vault.open(where, "custody.sign"), { kind: "refused", code: "custody" });
  const rotated = new Vault(store, keyring(`2:${K2},1:${K1}`));
  assert.deepEqual(await rotated.rewrap(), { rewrapped: 0, skipped: 0, discarded: [] });
  const held = store.connections.get(id)!.sealed!;
  assert.equal(held.scheme, "vault");
  if (held.scheme !== "vault") return;
  const answer = {
    ok: true as const,
    orgId: "firm-a",
    provider: "psc.simulador",
    externalId: "advogada-1",
    status: "connected" as const,
    expiresAt: until,
    envelope: held.envelope,
  };
  const opened = rotated.openAnswer(where, answer);
  assert.equal(opened.kind === "opened" && opened.payload.access_token, TOKEN);
  assert.deepEqual(rotated.openAnswer({ orgId: "firm-b", connectionId: id }, answer), {
    kind: "refused",
    code: "tampered",
  });
});
