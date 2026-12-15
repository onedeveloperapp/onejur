#!/usr/bin/env node
/**
 * Applies this commit's database to a hosted environment (docs/PLANO.md 3.1 and 4.8, "Fluxo"; F9), for the CI's
 * `entregar` job only:
 *
 *   node scripts/db/migrate-hosted.mjs homologacao     STAGING_DATABASE_URL, the staging's session pooler
 *   node scripts/db/migrate-hosted.mjs producao        PRODUCTION_DATABASE_URL, production's session pooler
 *
 * The checkout is the commit (GITHUB_SHA), with the ancestry check on: a database marked as another environment, or an
 * object applied from a commit this one does not have, stops it. Migrations only add (the contract comes in a later
 * delivery). It prints no credential: the URL is read by name and never echoed, not even in an error.
 */
import path from "node:path";
import postgres from "postgres";
import { ROOT } from "./lib.mjs";
import { migrate, MigrationRefused } from "./migrator.mjs";

const TARGETS = {
  homologacao: "STAGING_DATABASE_URL",
  producao: "PRODUCTION_DATABASE_URL",
};

const environment = process.argv[2];
const variable = TARGETS[environment];
let sql;
try {
  if (!variable) throw new Error(`name the environment: ${Object.keys(TARGETS).join(" or ")}`);
  const value = process.env[variable]?.trim();
  if (!value) throw new Error(`${variable} is not set`);
  let host;
  try {
    host = new URL(value).hostname;
  } catch {
    throw new Error(`${variable} does not read as a URL (its value is not shown)`);
  }
  if (!/\.pooler\.supabase\.com$/u.test(host)) throw new Error(`${variable} is not a Supabase pooler address`);
  const commit = process.env.GITHUB_SHA?.trim() || null;
  sql = postgres(value, {
    max: 1,
    prepare: false,
    ssl: "require",
    connect_timeout: 20,
    onnotice: () => {},
    connection: { application_name: `db-migrate-${environment}` },
  });
  console.log(`Applying ${commit ? commit.slice(0, 8) : "this checkout"} on ${host} as "${environment}".`);
  const result = await migrate(sql, {
    environment,
    checkAncestry: true,
    commit,
    dbDir: path.join(ROOT, "packages", "db"),
    log: (line) => console.log(line),
  });
  console.log(`applied: ${result.migrations.length} migrations, ${result.repeatables.length} repeatable objects.`);
} catch (error) {
  if (error instanceof MigrationRefused) {
    console.error(`MIGRATION REFUSED\n${error.lines.map((l) => `  ${l}`).join("\n")}`);
  } else {
    // A connection error may carry the address: say only the class of the failure.
    const safe = error?.code
      ? `${error.code}${error.migrationLabel ? ` in ${error.migrationLabel}` : ""}`
      : error?.message;
    console.error(
      `db:migrate (${environment ?? "?"}) stopped: ${String(safe).replace(/postgres(ql)?:\/\/\S+/gu, "[address]")}`,
    );
  }
  process.exitCode = 1;
} finally {
  if (sql) await sql.end({ timeout: 5 });
}
