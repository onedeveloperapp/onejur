// What the two custodies must do (parity ID-059, ID-060), with no key and no database: the court login opens only in
// the browser that holds the private keys, a seal moved to another place does not open, a use is declared before the
// seal opens and kept, a cloud signature lasts at most 7 days and is tested once, the batch's code is handed once
// within two minutes, the general read and the rotation never reach a custody, and a seal nothing opens ends it.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import test from "node:test";
import {
  courtPublicOf,
  generateCourtKeyPair,
  openFromCourt,
  parseCourtKeyring,
  sealForCourt,
  type CourtKeyring,
} from "./court.ts";
import { parseKeyring, VaultOpenError, type Keyring } from "./crypto.ts";
import { checkCourtLogin, checkUse, Custody } from "./custody.ts";
import { FakeVaultStore } from "./fake.ts";
import { Vault } from "./vault.ts";

const NOW = Date.parse("2099-03-10T12:00:00Z");
const HOUR = 3_600_000;
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const ring = (raw: string): CourtKeyring => {
  const parsed = parseCourtKeyring(raw);
  if (!parsed.ok) throw new Error(parsed.detail);
  return parsed.keyring;
};
const vaultRing = (): Keyring => {
  const parsed = parseKeyring(`1:${randomBytes(32).toString("base64")}`);
  if (!parsed.ok) throw new Error(parsed.detail);
  return parsed.keyring;
};

const P1 = generateCourtKeyPair();
const P2 = generateCourtKeyPair();
const LOGIN = { login: "12345678909", password: "senha-de-ensaio-0000" };

function setup(start = NOW) {
  let clock = start;
  const store = new FakeVaultStore(() => clock);
  const vault = vaultRing();
  const app = new Custody(store, { vault, courtPublic: ring(`1:${P1.publicKey}`) }, () => clock);
  const browser = new Custody(store, { vault, courtPrivate: ring(`1:${P1.privateKey}`) }, () => clock);
  const signature = store.begin("firm-a", "psc.simulador", null, "cloud_signature", "lawyer-1");
  const court = store.begin("firm-a", "court.tjgo.projudi", null, "court_login", "lawyer-1");
  return {
    store,
    vault,
    app,
    browser,
    sig: { orgId: "firm-a", connectionId: signature, ownerId: "lawyer-1" },
    court: { orgId: "firm-a", connectionId: court, ownerId: "lawyer-1" },
    tick: (ms: number) => {
      clock += ms;
    },
  };
}

test("the court keyring reads version:base64 of 32 bytes and refuses anything else", () => {
  assert.equal(parseCourtKeyring("").ok, false);
  assert.equal(parseCourtKeyring("1:abc").ok, false);
  assert.equal(parseCourtKeyring(`1:${P1.publicKey},1:${P2.publicKey}`).ok, false);
  const both = ring(`1:${P1.publicKey},2:${P2.publicKey}`);
  assert.equal(both.current, 2);
  assert.equal(courtPublicOf(P1.privateKey), P1.publicKey);
  const bad = parseCourtKeyring(`1:${P1.privateKey.slice(0, 20)}`);
  assert.ok(!bad.ok && !bad.detail.includes(P1.privateKey.slice(0, 20)));
});

test("a court seal opens only with the private key of its version, in its place and for its subject", () => {
  const where = { orgId: "firm-a", connectionId: "c-1" };
  const sealed = sealForCourt(ring(`1:${P1.publicKey}`), LOGIN, where);
  assert.ok(!JSON.stringify(sealed).includes(LOGIN.password));
  assert.deepEqual(openFromCourt(ring(`1:${P1.privateKey}`), sealed, where), LOGIN);
  const fails = (fn: () => unknown, code: string) =>
    assert.throws(fn, (e: unknown) => e instanceof VaultOpenError && e.code === code);
  // The app's public keyring cannot open what it sealed.
  fails(() => openFromCourt(ring(`1:${P1.publicKey}`), sealed, where), "tampered");
  fails(() => openFromCourt(ring(`1:${P2.privateKey}`), sealed, where), "tampered");
  fails(() => openFromCourt(ring(`2:${P1.privateKey}`), sealed, where), "unknown_key_version");
  fails(() => openFromCourt(ring(`1:${P1.privateKey}`), sealed, { orgId: "firm-b", connectionId: "c-1" }), "tampered");
  fails(() => openFromCourt(ring(`1:${P1.privateKey}`), sealed, { ...where, connectionId: "c-2" }), "tampered");
  fails(() => openFromCourt(ring(`1:${P1.privateKey}`), sealed, where, "batch-1"), "tampered");
  fails(
    () => openFromCourt(ring(`1:${P1.privateKey}`), { ...sealed, tag: sealed.iv + "AAAAAAAA==" }, where),
    "tampered",
  );
  // Two seals of the same login never look alike.
  assert.notEqual(sealForCourt(ring(`1:${P1.publicKey}`), LOGIN, where).ciphertext, sealed.ciphertext);
});

test("a court login is exactly a login and a password; nothing else is kept", () => {
  assert.equal(checkCourtLogin(LOGIN), null);
  assert.equal(checkCourtLogin({ ...LOGIN, totp_seed: "x" }), "login_fields");
  assert.equal(checkCourtLogin({ login: "a" }), "login_fields");
  assert.equal(checkCourtLogin({ login: "a", password: "" }), "login_invalid");
  assert.equal(checkCourtLogin({ login: "a\nb", password: "c" }), "login_invalid");
});

test("the app seals the court login and cannot read it; the browser opens it for a declared batch, on record", async () => {
  const { store, app, browser, court } = setup();
  assert.deepEqual(await app.sealCourtLogin(court, LOGIN), { kind: "sealed", replaced: false });
  assert.deepEqual(await app.openCourtLogin(court, { purpose: "filing.batch", subjectId: "batch-1" }), {
    kind: "refused",
    code: "no_keys",
  });
  assert.equal((await browser.sealCourtLogin(court, LOGIN)).kind, "refused");
  assert.deepEqual(await browser.openCourtLogin(court, { purpose: "filing.batch" }), {
    kind: "refused",
    code: "invalid_use",
  });
  assert.deepEqual(await browser.openCourtLogin(court, { purpose: "filing.package", subjectId: "b" }), {
    kind: "refused",
    code: "invalid_purpose",
  });
  assert.equal(store.uses.length, 0, "a refused use opens nothing and records nothing");
  const opened = await browser.openCourtLogin(court, { purpose: "filing.batch", subjectId: "batch-1" });
  assert.equal(opened.kind, "opened");
  if (opened.kind !== "opened") return;
  assert.deepEqual(opened.payload, LOGIN);
  assert.equal(store.uses[0]?.subjectId, "batch-1");
  await browser.finish(court, opened.useId, { ok: true, count: 3 });
  assert.equal(store.uses[0]?.status, "done");
  assert.equal(store.uses[0]?.count, 3);
});

test("the general read and the rotation never reach a custody, and a vendor token's door refuses one", async () => {
  const { store, vault, app, sig, court } = setup();
  await app.sealCourtLogin(court, LOGIN);
  await app.sealCloudSignature(sig, { access_token: "sessao-de-ensaio" }, new Date(NOW + HOUR).toISOString());
  const general = new Vault(store, vault);
  assert.deepEqual(await general.open(court, "court.read"), { kind: "refused", code: "custody" });
  assert.deepEqual(await general.open(sig, "psc.read"), { kind: "refused", code: "custody" });
  assert.deepEqual(await general.seal(sig, { access_token: "x" }), { kind: "refused", code: "custody" });
  assert.deepEqual(await store.rewrapPending(99, 10), []);
});

test("a cloud signature lasts at most 7 days, is tested once soon after it arrives, and signs only declared files", async () => {
  const { store, app, browser, sig, tick } = setup();
  const token = { access_token: "sessao-de-ensaio" };
  assert.deepEqual(await app.sealCloudSignature(sig, token, new Date(NOW + 8 * 24 * HOUR).toISOString()), {
    kind: "refused",
    code: "too_long",
  });
  assert.deepEqual(await app.sealCloudSignature(sig, token, new Date(NOW - 1).toISOString()), {
    kind: "refused",
    code: "already_expired",
  });
  assert.deepEqual(await app.sealCloudSignature(sig, { pin: "1234" }, new Date(NOW + HOUR).toISOString()), {
    kind: "refused",
    code: "credential_field",
  });
  const until = new Date(NOW + 7 * 24 * HOUR).toISOString();
  assert.deepEqual(await app.sealCloudSignature(sig, token, until), { kind: "sealed", replaced: false });
  // The browser holds no vault key: it never opens a cloud signature.
  assert.equal((await browser.openCloudSignature(sig, { purpose: "filing.package" })).kind, "refused");
  const text = sha("texto de ensaio");
  const check = await app.openCloudSignature(sig, { purpose: "authorization.check", documents: [text] });
  assert.equal(check.kind, "opened");
  assert.deepEqual(await app.openCloudSignature(sig, { purpose: "authorization.check", documents: [text] }), {
    kind: "refused",
    code: "check_used",
  });
  assert.deepEqual(await app.openCloudSignature(sig, { purpose: "filing.package", documents: ["nao-e-um-hash"] }), {
    kind: "refused",
    code: "invalid_documents",
  });
  assert.deepEqual(await app.openCloudSignature(sig, { purpose: "filing.package", documents: [text] }), {
    kind: "refused",
    code: "invalid_use",
  });
  const files = [sha("peticao"), sha("procuracao")];
  const signing = await app.openCloudSignature(sig, {
    purpose: "filing.package",
    subjectId: "pkg-1",
    documents: files,
  });
  assert.equal(signing.kind, "opened");
  assert.deepEqual(store.uses.at(-1)?.documents, files);
  // Once its end comes, nothing opens it and the seal is gone.
  tick(7 * 24 * HOUR);
  assert.deepEqual(
    await app.openCloudSignature(sig, { purpose: "filing.package", subjectId: "pkg-2", documents: files }),
    {
      kind: "refused",
      code: "expired",
    },
  );
  assert.equal(store.connections.get(sig.connectionId)?.sealed, null);
});

test("a cloud signature's test comes within 15 minutes of the seal", async () => {
  const { app, sig, tick } = setup();
  await app.sealCloudSignature(sig, { access_token: "sessao" }, new Date(NOW + 24 * HOUR).toISOString());
  tick(16 * 60_000);
  assert.deepEqual(await app.openCloudSignature(sig, { purpose: "authorization.check", documents: [sha("t")] }), {
    kind: "refused",
    code: "check_late",
  });
});

test("the court's code of a batch is handed once, to that batch, within two minutes", async () => {
  const { app, browser, court, tick } = setup();
  assert.deepEqual(await app.sealBatchCode(court, "batch-1", "123456"), { kind: "refused", code: "pending" });
  await app.sealCourtLogin(court, LOGIN);
  assert.deepEqual(await app.sealBatchCode(court, "batch-1", "12 34"), { kind: "refused", code: "code_invalid" });
  assert.deepEqual(await app.sealBatchCode(court, "batch-1", "123456"), { kind: "sealed", replaced: false });
  assert.equal(await app.takeBatchCode(court, "batch-1"), null, "the app cannot read it back");
  assert.equal(await browser.takeBatchCode(court, "batch-1"), "123456");
  assert.equal(await browser.takeBatchCode(court, "batch-1"), null, "once");
  await app.sealBatchCode(court, "batch-2", "654321");
  tick(2 * 60_000 + 1);
  assert.equal(await browser.takeBatchCode(court, "batch-2"), null, "two minutes");
});

test("a seal nothing opens ends the custody, and a system's end discards it at once", async () => {
  const { store, app, court, sig } = setup();
  await app.sealCourtLogin(court, LOGIN);
  const retired = new Custody(store, { courtPrivate: ring(`2:${P2.privateKey}`) }, () => NOW);
  assert.deepEqual(await retired.openCourtLogin(court, { purpose: "login.check" }), {
    kind: "refused",
    code: "key_retired",
  });
  assert.equal(store.uses.at(-1)?.status, "failed");
  assert.equal(store.connections.get(court.connectionId)?.status, "disconnected");
  assert.equal(store.connections.get(court.connectionId)?.lastError, "key_retired");
  await app.sealCloudSignature(sig, { access_token: "sessao" }, new Date(NOW + HOUR).toISOString());
  await app.end(sig, "psc_refused");
  assert.equal(store.connections.get(sig.connectionId)?.sealed, null);
  assert.deepEqual(await app.sealCloudSignature(sig, { access_token: "x" }, new Date(NOW + HOUR).toISOString()), {
    kind: "refused",
    code: "disconnected",
  });
});

test("the server seals a custody only for the lawyer it is of", async () => {
  const { app, sig, court } = setup();
  const until = new Date(NOW + HOUR).toISOString();
  assert.deepEqual(await app.sealCloudSignature({ ...sig, ownerId: "lawyer-2" }, { access_token: "x" }, until), {
    kind: "refused",
    code: "not_found",
  });
  await app.sealCourtLogin(court, LOGIN);
  assert.deepEqual(await app.sealBatchCode({ ...court, ownerId: "lawyer-2" }, "batch-1", "123456"), {
    kind: "refused",
    code: "not_found",
  });
});

test("a use is checked before the store is asked", () => {
  assert.equal(checkUse({ purpose: "login.check", documents: [sha("x")] }, "court_login"), "invalid_use");
  assert.equal(
    checkUse({ purpose: "authorization.check", documents: [sha("x")], subjectId: "s" }, "cloud_signature"),
    "invalid_use",
  );
  assert.equal(
    checkUse(
      { purpose: "filing.package", subjectId: "s", documents: Array.from({ length: 201 }, (_, i) => sha(`${i}`)) },
      "cloud_signature",
    ),
    "invalid_documents",
  );
});
