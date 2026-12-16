#!/usr/bin/env node
// The request's path end to end (docs/PLANO.md 4.3), against a running build of the app and its Supabase project:
//   node scripts/medidas/caminho.mjs http://localhost:3200
// It creates an invented account (confirmed by the administration API, no e-mail), a firm and its membership, signs in
// as the browser would (the session in @supabase/ssr's cookie), asks for /inicio, and checks the interceptor sends a
// request with no session to sign in. Then it deletes what it made. It prints codes, words of the page and times,
// never a token, a password or a key.
import crypto from "node:crypto";
import postgres from "postgres";
import { pct, readEnv, safeError } from "./env.mjs";

const app = process.argv[2] ?? "http://localhost:3200";
const base = new URL(readEnv("SUPABASE_URL")).origin;
const ref = new URL(base).hostname.split(".")[0];
const secret = readEnv("SUPABASE_SECRET_KEY");
const publishable = readEnv("SUPABASE_PUBLISHABLE_KEY");
const admin = postgres(readEnv("DATABASE_SESSION_URL"), { max: 1, prepare: false, ssl: "require", onnotice: () => {} });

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

/** The session as @supabase/ssr keeps it: "base64-" and the JSON, split in chunks of 3180 characters when long. */
function sessionCookies(session) {
  const name = `sb-${ref}-auth-token`;
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  if (value.length <= 3180) return `${name}=${value}`;
  const parts = [];
  for (let i = 0; i * 3180 < value.length; i += 1) parts.push(`${name}.${i}=${value.slice(i * 3180, (i + 1) * 3180)}`);
  return parts.join("; ");
}

let userId;
let firmId;
try {
  const email = `medida.caminho.${crypto.randomBytes(4).toString("hex")}@exemplo.test`;
  const password = crypto.randomBytes(18).toString("base64url");
  userId = (
    await call("/auth/v1/admin/users", { method: "POST", key: secret, body: { email, password, email_confirm: true } })
  ).id;
  await admin`insert into core.profiles (id, display_name) values (${userId}, 'Pessoa Inventada')`;
  [{ id: firmId }] =
    await admin`insert into core.firms (name, created_by, stand_ins_since) values ('Escritório Inventado', ${userId}, now()) returning id`;
  await admin`insert into core.memberships (org_id, user_id, role, firm_function) values (${firmId}, ${userId}, 'owner', 'socio')`;

  const session = await call("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } });
  const cookie = sessionCookies(session);

  const anonymous = await fetch(`${app}/inicio`, { redirect: "manual" });
  console.log(`/inicio with no session: ${anonymous.status} to ${anonymous.headers.get("location") ?? "-"}`);

  const times = [];
  let text = "";
  for (let i = 0; i < 6; i += 1) {
    const t = performance.now();
    const page = await fetch(`${app}/inicio`, { headers: { cookie }, redirect: "manual" });
    text = await page.text();
    times.push(performance.now() - t);
    if (i === 0) console.log(`/inicio signed in: ${page.status}`);
  }
  const said = /Esperando por você: \d+\./u.exec(text)?.[0] ?? "(the expected line is missing)";
  console.log(
    `the page says: "${said}"; ${text.includes("O OneJur está atrasado") ? "the worker is late" : "the worker is on time"}`,
  );
  console.log(
    `/inicio, six requests from here: p50 ${pct(times, 50).toFixed(0)} ms, max ${Math.max(...times).toFixed(0)} ms`,
  );
} catch (error) {
  console.error(
    `path measurement failed: ${safeError(error)} ${error?.message?.includes("answered") ? error.message : ""}`,
  );
  process.exitCode = 1;
} finally {
  try {
    if (firmId) await admin`delete from core.firms where id = ${firmId}`;
    if (userId) await call(`/auth/v1/admin/users/${userId}`, { method: "DELETE", key: secret });
    console.log("the invented account and firm were deleted");
  } catch (error) {
    console.error(`could not clean up: ${safeError(error)}`);
  }
  await admin.end({ timeout: 5 });
}
