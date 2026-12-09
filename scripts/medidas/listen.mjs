#!/usr/bin/env node
// Measure 3 of docs/PLANO.md 13.1, from wherever it runs: LISTEN through the session pooler, and the time from a
// NOTIFY to its arrival, with the round trip of a plain select for comparison.
//   node scripts/medidas/listen.mjs [count]
import postgres from "postgres";
import { hostOf, pct, readEnv, safeError } from "./env.mjs";

const count = Number(process.argv[2] ?? 20);
const url = readEnv("DATABASE_SESSION_URL");
const options = { max: 1, prepare: false, ssl: "require", connect_timeout: 20, onnotice: () => {} };
const listener = postgres(url, { ...options, connection: { application_name: "medida-listen" } });
const notifier = postgres(url, { ...options, connection: { application_name: "medida-notify" } });
try {
  const sent = new Map();
  const delays = [];
  let resolveAll;
  const all = new Promise((resolve) => (resolveAll = resolve));
  await listener.listen("medida", (payload) => {
    const at = sent.get(payload);
    if (at !== undefined) delays.push(performance.now() - at);
    if (delays.length === count) resolveAll();
  });
  const rtts = [];
  for (let i = 0; i < 10; i += 1) {
    const t = performance.now();
    await notifier`select 1`;
    rtts.push(performance.now() - t);
  }
  for (let i = 0; i < count; i += 1) {
    const payload = `n${i}`;
    sent.set(payload, performance.now());
    await notifier`select pg_notify('medida', ${payload})`;
    await new Promise((r) => setTimeout(r, 100));
  }
  await Promise.race([all, new Promise((r) => setTimeout(r, 15000))]);
  const [{ apps }] =
    await notifier`select count(*)::int as apps from pg_stat_activity where application_name like 'medida-%'`;
  console.log(`host ${hostOf(url)} (session pooler)`);
  console.log(`select 1 round trip: p50 ${pct(rtts, 50).toFixed(0)} ms, p95 ${pct(rtts, 95).toFixed(0)} ms`);
  console.log(
    `NOTIFY to arrival: ${delays.length}/${count} arrived, p50 ${pct(delays, 50)?.toFixed(0)} ms, p95 ${pct(delays, 95)?.toFixed(0)} ms, max ${Math.max(...delays).toFixed(0)} ms`,
  );
  console.log(`application_name seen through the pooler in pg_stat_activity: ${apps} of 2 connections`);
  await notifier`set application_name = 'medida-depois'`;
  const [{ after }] =
    await notifier`select count(*)::int as after from pg_stat_activity where application_name = 'medida-depois'`;
  console.log(`application_name set after connecting, seen in pg_stat_activity: ${after} of 1 connection`);
} catch (error) {
  console.error(`listen measurement failed: ${safeError(error)}`);
  process.exitCode = 1;
} finally {
  await listener.end({ timeout: 5 });
  await notifier.end({ timeout: 5 });
}
