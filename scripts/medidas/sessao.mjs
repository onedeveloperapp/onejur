#!/usr/bin/env node
// Measures 1 and 2 of docs/PLANO.md 13.1 against a Supabase project, with an invented account it creates and deletes:
//   1. the token's algorithm and lifetime, and its signature checked locally against the project's public keys;
//   2. api.my_viewer() refusing, on the next request, a session that signed out or a person who was banned, while
//      the token itself is still valid (the definer functions read auth.sessions and auth.users on the real project).
// It prints codes, algorithms and times: never a token, a password, a key or an address.
//   node scripts/medidas/sessao.mjs
import crypto from "node:crypto";
import postgres from "postgres";
import { readEnv, safeError } from "./env.mjs";

const base = new URL(readEnv("SUPABASE_URL")).origin;
const secret = readEnv("SUPABASE_SECRET_KEY");
const publishable = readEnv("SUPABASE_PUBLISHABLE_KEY");
const sql = postgres(readEnv("DATABASE_URL"), { max: 1, prepare: false, ssl: "require", onnotice: () => {} });

const b64url = (s) => Buffer.from(s, "base64url");
const call = async (path, { method = "GET", key = publishable, bearer, body } = {}) => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      apikey: key,
      "content-type": "application/json",
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path.split("?")[0]} answered ${response.status}`);
  return text ? JSON.parse(text) : null;
};

async function viewerCode(claims) {
  const [setup, rows] = await sql.begin((tx) => [
    tx`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true), set_config('role', 'authenticated', true)`,
    tx`select code from api.my_viewer()`,
  ]);
  void setup;
  return rows[0].code;
}

async function signIn(email, password) {
  return call("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } });
}

let userId;
try {
  const email = `medida.sessao.${crypto.randomBytes(4).toString("hex")}@exemplo.test`;
  const password = crypto.randomBytes(18).toString("base64url");
  const created = await call("/auth/v1/admin/users", {
    method: "POST",
    key: secret,
    body: { email, password, email_confirm: true },
  });
  userId = created.id;

  // Measure 1: the token and its local check.
  const first = await signIn(email, password);
  const [h, p, s] = first.access_token.split(".");
  const header = JSON.parse(b64url(h).toString());
  const claims = JSON.parse(b64url(p).toString());
  const jwks = await (await fetch(`${base}/auth/v1/.well-known/jwks.json`)).json();
  const jwk = jwks.keys.find((k) => k.kid === header.kid);
  const key = await crypto.webcrypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, [
    "verify",
  ]);
  const data = Buffer.from(`${h}.${p}`);
  const t0 = performance.now();
  let valid = false;
  for (let i = 0; i < 200; i += 1)
    valid = await crypto.webcrypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, b64url(s), data);
  const perCheck = (performance.now() - t0) / 200;
  const tampered = await crypto.webcrypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    b64url(s),
    Buffer.from(`${h}.${p}x`),
  );
  console.log(
    `token: alg ${header.alg}, key ${jwk ? "found by kid in the public keys" : "NOT in the public keys"}, lifetime ${(claims.exp - claims.iat) / 60} min, aal ${claims.aal}, session_id ${claims.session_id ? "present" : "missing"}`,
  );
  console.log(
    `local check: ${valid ? "valid" : "INVALID"}, a changed payload ${tampered ? "ACCEPTED" : "refused"}, ${(perCheck * 1000).toFixed(0)} µs per check, no network`,
  );

  // Measure 2: the next request after a sign-out, and after a ban, with tokens that are still valid.
  console.log(`my_viewer with the live session: ${await viewerCode(claims)}`);
  await call("/auth/v1/logout?scope=local", { method: "POST", bearer: first.access_token });
  console.log(`my_viewer after the sign-out, same token: ${await viewerCode(claims)}`);
  const second = await signIn(email, password);
  const claims2 = JSON.parse(b64url(second.access_token.split(".")[1]).toString());
  console.log(`my_viewer with a new session: ${await viewerCode(claims2)}`);
  await call(`/auth/v1/admin/users/${userId}`, { method: "PUT", key: secret, body: { ban_duration: "1h" } });
  console.log(`my_viewer after a ban, same token: ${await viewerCode(claims2)}`);
} catch (error) {
  console.error(
    `session measurement failed: ${error?.code ? error.code : error?.message?.replace(/eyJ[\w.-]+/gu, "[token]")}`,
  );
  process.exitCode = 1;
} finally {
  if (userId) {
    try {
      await call(`/auth/v1/admin/users/${userId}`, { method: "DELETE", key: secret });
      console.log("the invented account was deleted");
    } catch (error) {
      console.error(`could not delete the invented account: ${safeError(error)}`);
    }
  }
  await sql.end({ timeout: 5 });
}
