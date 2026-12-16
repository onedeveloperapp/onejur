#!/usr/bin/env node
// The walk of the firm's files on the Free project, with the worker on the VPS (parity CA-055 and CA-056; measure 18):
// two invented people in two invented firms. The first reserves an upload as the app does (its own login, the claims
// in the transaction), the app's REST signs the address, the bytes go by a PUT with no key, the person says so, and
// the worker measures them over S3 and keeps the PDF; the second firm reads nothing of it; the download address opens
// the same bytes; a page renamed to .pdf is rejected and the worker removes its bytes. Everything it made is deleted
// at the end. Prints states and times, never a key, a token or an address.
//   node scripts/medidas/arquivos.mjs
import crypto from "node:crypto";
import postgres from "postgres";
import { readEnv, safeError } from "./env.mjs";

const base = new URL(readEnv("SUPABASE_URL")).origin;
const secret = readEnv("SUPABASE_SECRET_KEY");
const publishable = readEnv("SUPABASE_PUBLISHABLE_KEY");
const admin = postgres(readEnv("DATABASE_SESSION_URL"), { max: 1, prepare: false, ssl: "require", onnotice: () => {} });
const app = postgres(readEnv("APP_DATABASE_URL"), { max: 2, prepare: false, ssl: "require", onnotice: () => {} });
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const PAGE = Buffer.from("<!doctype html><html><body>%PDF-1.4</body></html>");
const sha = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

const call = async (path, { method = "GET", key = publishable, body } = {}) => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { apikey: key, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(`${method} ${path.split("?")[0]} answered ${response.status}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
};

const made = { users: [], firms: [], paths: [] };
async function invented(label) {
  const email = `medida.arquivos.${label}.${crypto.randomBytes(3).toString("hex")}@exemplo.test`;
  const password = crypto.randomBytes(18).toString("base64url");
  const user = await call("/auth/v1/admin/users", {
    method: "POST",
    key: secret,
    body: { email, password, email_confirm: true },
  });
  made.users.push(user.id);
  await admin`insert into core.profiles (id, display_name) values (${user.id}, 'Pessoa Inventada')`;
  const [{ id: firm }] =
    await admin`insert into core.firms (name, created_by, stand_ins_since) values (${`Escritório Arquivos ${label}`}, ${user.id}, now()) returning id`;
  made.firms.push(firm);
  await admin`insert into core.memberships (org_id, user_id, role, firm_function) values (${firm}, ${user.id}, 'owner', 'socio')`;
  const session = await call("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } });
  const claims = JSON.parse(Buffer.from(session.access_token.split(".")[1], "base64url").toString("utf8"));
  return { firm, claims: { sub: claims.sub, role: "authenticated", aal: claims.aal, session_id: claims.session_id } };
}

/** As src/infra/db.ts does: the app's own login, the claims and the role in the transaction. */
const as = (person, work) =>
  app.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify(person.claims)}, true), set_config('role', 'authenticated', true)`;
    const [viewer] = await tx`select ok, code from api.my_viewer()`;
    if (!viewer?.ok) throw Object.assign(new Error("viewer"), { code: viewer?.code ?? "viewer_missing" });
    return work(tx);
  });

const storage = (path, init = {}) =>
  fetch(`${base}/storage/v1${path}`, {
    ...init,
    headers: { apikey: secret, "content-type": "application/json", ...init.headers },
  });

async function upload(person, name, bytes) {
  const [reserved] = await as(
    person,
    (tx) => tx`select * from api.file_reserve('upload', ${name}, 'application/pdf', ${bytes.length})`,
  );
  made.paths.push(reserved.path);
  const signed = await (
    await storage(`/object/upload/sign/firm-files/${reserved.path}`, { method: "POST", body: "{}" })
  ).json();
  const put = await fetch(`${base}/storage/v1${signed.url}`, {
    method: "PUT",
    headers: { "content-type": "application/pdf", "x-upsert": "false" },
    body: bytes,
  });
  const [{ state }] = await as(person, (tx) => tx`select api.file_finish(${reserved.file_id}) as state`);
  console.log(`${name}: reserved, PUT ${put.status}, finish says ${state}`);
  return reserved;
}

async function settled(fileId) {
  const started = performance.now();
  for (;;) {
    const [row] = await admin`select state, rejected_reason, sha256, pages from docs.files where id = ${fileId}`;
    const [job] =
      await admin`select state, last_error_code from ops.jobs where kind = 'docs.file_measure' and key = ${fileId}`;
    if (row?.state !== "reserved") return { ...row, ms: Math.round(performance.now() - started) };
    if (job?.state === "dead") return { state: "dead", code: job.last_error_code };
    if (performance.now() - started > 30_000) return { state: "still reserved after 30 s", job: job?.state ?? "none" };
    await new Promise((r) => setTimeout(r, 200));
  }
}

// A measure this walk lets die raises the platform's alert; only an alert the walk raised is deleted at the end.
const alertsBefore = (await admin`select id from ops.alerts where kind = 'job_dead' and key = 'docs.file_measure'`).map(
  (r) => r.id,
);

try {
  const a = await invented("a");
  const b = await invented("b");

  const kept = await upload(a, "Contrato de teste.pdf", PDF);
  const measured = await settled(kept.file_id);
  console.log(
    `measured: ${measured.state}${measured.code ? ` (${measured.code})` : ""} in ${measured.ms ?? "-"} ms${measured.state === "stored" ? `, hash ${measured.sha256 === sha(PDF) ? "matches" : "differs"}` : ""}`,
  );
  if (measured.state === "dead" && measured.code === "storage_refused")
    console.log("  the worker has no Storage S3 key yet (STORAGE_S3_KEY_ID and STORAGE_S3_SECRET in worker.env)");

  const seen = await as(b, (tx) => tx`select count(*)::int as n from docs.files where id = ${kept.file_id}`);
  console.log(`the other firm reads ${seen[0].n} row of it`);

  if (measured.state === "stored") {
    const signed = await (
      await storage(`/object/sign/firm-files/${kept.path}`, { method: "POST", body: JSON.stringify({ expiresIn: 60 }) })
    ).json();
    const opened = await fetch(
      `${base}/storage/v1${signed.signedURL}&download=${encodeURIComponent("Contrato de teste.pdf")}`,
    );
    const bytes = Buffer.from(await opened.arrayBuffer());
    console.log(`download: ${opened.status}, ${sha(bytes) === sha(PDF) ? "the same bytes" : "other bytes"}`);

    const page = await upload(a, "pagina.pdf", PAGE);
    const judged = await settled(page.file_id);
    console.log(`the page renamed to .pdf: ${judged.state} (${judged.rejected_reason ?? judged.code ?? "-"})`);
    const started = performance.now();
    let status = 200;
    while (status === 200 && performance.now() - started < 30_000) {
      status = (await storage(`/object/info/firm-files/${page.path}`)).status;
      if (status === 200) await new Promise((r) => setTimeout(r, 300));
    }
    console.log(
      `its bytes ${status === 200 ? "are still there after 30 s" : `left the bucket in ${Math.round(performance.now() - started)} ms`}`,
    );
  }
} catch (error) {
  console.error(`the walk stopped: ${safeError(error)}`);
  process.exitCode = 1;
} finally {
  try {
    if (made.paths.length)
      await storage("/object/firm-files", { method: "DELETE", body: JSON.stringify({ prefixes: made.paths }) });
    // The trail only grows, but for an erasure: the firms leave with their events inside one.
    await admin.begin(async (tx) => {
      await tx`select set_config('app.erasure', 'on', true)`;
      await tx`delete from core.firms where id = any(${made.firms}::uuid[])`;
      await tx`delete from ops.alerts where kind = 'job_dead' and key = 'docs.file_measure' and not (id = any(${alertsBefore}::bigint[]))`;
    });
    for (const user of made.users) await call(`/auth/v1/admin/users/${user}`, { method: "DELETE", key: secret });
    console.log("the invented accounts, firms and files were deleted");
  } catch (error) {
    console.error(`could not clean up: ${safeError(error)}`);
  }
  await app.end({ timeout: 5 });
  await admin.end({ timeout: 5 });
  process.exit(process.exitCode ?? 0);
}
