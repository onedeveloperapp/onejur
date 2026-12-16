#!/usr/bin/env node
// Measure 5 of docs/PLANO.md 13.1, against a Supabase project with the worker running: the firm's private channel,
// its policy on realtime.messages and the fold's realtime.send, end to end. Two invented people in two invented
// firms: the first joins its firm's channel, the second tries to join the first's and must be refused; a write to the
// first firm moves a mark, the worker folds it and the channel carries it. Prints statuses and times, no credential.
//   node scripts/medidas/realtime.mjs
import crypto from "node:crypto";
import { RealtimeClient } from "@supabase/realtime-js";
import postgres from "postgres";
import { pct, readEnv, safeError } from "./env.mjs";

const base = new URL(readEnv("SUPABASE_URL")).origin;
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

const made = { users: [], firms: [] };
async function invented(label) {
  const email = `medida.realtime.${label}.${crypto.randomBytes(3).toString("hex")}@exemplo.test`;
  const password = crypto.randomBytes(18).toString("base64url");
  const user = await call("/auth/v1/admin/users", {
    method: "POST",
    key: secret,
    body: { email, password, email_confirm: true },
  });
  made.users.push(user.id);
  await admin`insert into core.profiles (id, display_name) values (${user.id}, 'Pessoa Inventada')`;
  const [{ id: firm }] =
    await admin`insert into core.firms (name, created_by, stand_ins_since) values (${`Escritório Realtime ${label}`}, ${user.id}, now()) returning id`;
  made.firms.push(firm);
  await admin`insert into core.memberships (org_id, user_id, role, firm_function) values (${firm}, ${user.id}, 'owner', 'socio')`;
  const session = await call("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } });
  return { firm, token: session.access_token };
}

function join(token, topic) {
  const client = new RealtimeClient(`${base.replace(/^http/u, "ws")}/realtime/v1`, { params: { apikey: publishable } });
  const received = [];
  const statuses = [];
  return new Promise((resolve) => {
    let settled = false;
    const done = (status) => {
      if (settled) return;
      settled = true;
      resolve({ client, status, statuses, received });
    };
    void client.setAuth(token).then(() => {
      client
        .channel(topic, { config: { private: true } })
        .on("broadcast", { event: "marks" }, ({ payload }) => received.push({ at: performance.now(), payload }))
        .subscribe((status, error) => {
          statuses.push(error ? `${status} (${String(error.message ?? error).slice(0, 80)})` : status);
          if (status === "SUBSCRIBED") done(status);
        });
    });
    setTimeout(() => done(statuses.at(-1) ?? "NO_ANSWER"), 8_000);
  });
}

try {
  const a = await invented("a");
  const b = await invented("b");
  const own = await join(a.token, `firm:${a.firm}`);
  const other = await join(b.token, `firm:${a.firm}`);
  console.log(`A joining its firm's channel: ${own.statuses.join(" > ")}`);
  console.log(`B joining A's channel: ${other.statuses.join(" > ")}`);
  const waits = [];
  for (let i = 1; i <= 5; i += 1) {
    const before = own.received.length;
    const t = performance.now();
    await admin`update core.firms set name = ${`Escritório Realtime a ${i}`} where id = ${a.firm}`;
    for (let k = 0; k < 100 && own.received.length === before; k += 1) await new Promise((r) => setTimeout(r, 50));
    if (own.received.length > before) waits.push(own.received.at(-1).at - t);
    await new Promise((r) => setTimeout(r, 400));
  }
  console.log(
    `write to arrival on A's channel (the worker's fold after 300 ms, then Realtime): ${waits.length}/5 arrived, p50 ${pct(waits, 50)?.toFixed(0)} ms, max ${Math.max(...waits).toFixed(0)} ms`,
  );
  console.log(`B received on A's channel: ${other.received.length} message(s)`);
  const last = own.received.at(-1)?.payload;
  console.log(`the last message carries: ${last ? Object.keys(last.firm ?? {}).join(", ") : "nothing"}`);
  own.client.disconnect();
  other.client.disconnect();
} catch (error) {
  console.error(
    `realtime measurement failed: ${safeError(error)} ${error?.message?.includes("answered") ? error.message : ""}`,
  );
  process.exitCode = 1;
} finally {
  try {
    for (const firm of made.firms) await admin`delete from core.firms where id = ${firm}`;
    for (const user of made.users) await call(`/auth/v1/admin/users/${user}`, { method: "DELETE", key: secret });
    console.log("the invented accounts and firms were deleted");
  } catch (error) {
    console.error(`could not clean up: ${safeError(error)}`);
  }
  await admin.end({ timeout: 5 });
  process.exit(process.exitCode ?? 0);
}
