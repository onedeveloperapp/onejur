#!/usr/bin/env node
/**
 * Creates or rotates a login role of a Supabase project (docs/PLANO.md 13.1, measures 4 and 13), for the worker
 * (`--role worker_login --member app_worker`) or the app (later), and hands its connection strings to where they are
 * used, never to the screen:
 *
 *   node scripts/db/papel-login.mjs --role worker_login --member app_worker \
 *     --ssh root@187.53.106.93 --ssh-key ~/.ssh/one_vps --remote-file /opt/onejur/dev/worker.env
 *
 * The password is made here and sent to the database only as a SCRAM-SHA-256 verifier, so no statement the server
 * might log carries it. The role logs in, inherits its member role's grants, owns nothing and has no BYPASSRLS. The
 * script then connects as the role through both pooler modes and runs one call of the worker's, and only then
 * writes DATABASE_URL and DATABASE_SESSION_URL to the remote file (mode 600) through ssh's input. It reads the
 * administrator's address (DATABASE_SESSION_URL of apps/web/.env.local) by name and prints no credential.
 */
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import postgres from "postgres";
import { readEnv, safeError } from "../medidas/env.mjs";

const args = process.argv.slice(2);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const role = value("--role");
const members = (value("--member") ?? "").split(",").filter(Boolean);
const member = members.join(",");
const inherit = !args.includes("--noinherit");
if (!role || !members.length || ![role, ...members].every((r) => /^[a-z][a-z0-9_]*$/u.test(r))) {
  console.error(
    "Usage: --role <login role> --member <role it joins> [--ssh user@host --ssh-key file --remote-file path]",
  );
  process.exit(1);
}

function scramVerifier(password) {
  const salt = crypto.randomBytes(16);
  const iterations = 4096;
  const salted = crypto.pbkdf2Sync(password.normalize("NFKC"), salt, iterations, 32, "sha256");
  const clientKey = crypto.createHmac("sha256", salted).update("Client Key").digest();
  const storedKey = crypto.createHash("sha256").update(clientKey).digest();
  const serverKey = crypto.createHmac("sha256", salted).update("Server Key").digest();
  return `SCRAM-SHA-256$${iterations}:${salt.toString("base64")}$${storedKey.toString("base64")}:${serverKey.toString("base64")}`;
}

const adminUrl = new URL(readEnv("DATABASE_SESSION_URL"));
const transactionUrl = new URL(readEnv("DATABASE_URL"));
const ref = adminUrl.username.split(".")[1];
if (!ref) throw new Error("The administrator's address has no project reference in its user name.");
const password = crypto.randomBytes(24).toString("base64url");
const urlFor = (base) => {
  const u = new URL(base.href);
  u.username = `${role}.${ref}`;
  u.password = password;
  return u.href;
};

const admin = postgres(adminUrl.href, { max: 1, prepare: false, ssl: "require", onnotice: () => {} });
try {
  await admin.unsafe(`
    do $$
    begin
      if not exists (select 1 from pg_roles where rolname = '${role}') then
        create role ${role} login nocreatedb nocreaterole nobypassrls;
      end if;
    end
    $$;`);
  await admin.unsafe(
    `alter role ${role} with login ${inherit ? "inherit" : "noinherit"} nobypassrls password '${scramVerifier(password)}'`,
  );
  for (const m of members) await admin.unsafe(`grant ${m} to ${role}`);
  console.log(`Role ${role}: password set (as a SCRAM verifier), member of ${member}.`);
} catch (error) {
  console.error(`Could not set the role: ${safeError(error)}`);
  process.exit(1);
} finally {
  await admin.end({ timeout: 5 });
}

// Supavisor may take a moment to see a new role or password.
let checked = false;
for (let attempt = 1; attempt <= 6 && !checked; attempt += 1) {
  const session = postgres(urlFor(adminUrl), { max: 1, prepare: false, ssl: "require", onnotice: () => {} });
  const work = postgres(urlFor(transactionUrl), { max: 1, prepare: false, ssl: "require", onnotice: () => {} });
  try {
    const [a] =
      await session`select current_user as who, pg_try_advisory_lock(hashtext('papel-login-check')) as locked`;
    const [b] = inherit
      ? await work`select current_user as who, worker.next_due(array['ops.health_probe']) is not null as due`
      : await work.begin(async (tx) => {
          const [denied] = await tx`select has_schema_privilege('core', 'usage') as can`;
          if (denied.can) throw Object.assign(new Error("inherits"), { code: "reads_without_role" });
          await tx`select set_config('role', ${members[0]}, true)`;
          return tx`select current_user as who`;
        });
    console.log(
      inherit
        ? `Through the pooler as ${role}: session mode is ${a.who} (lock ${a.locked ? "taken" : "refused"}), transaction mode is ${b.who}, and worker.next_due answers.`
        : `Through the pooler as ${role}: it reads nothing without a role, and in transaction mode it took the role ${b.who}.`,
    );
    checked = true;
  } catch (error) {
    console.log(`Attempt ${attempt}: ${safeError(error)}`);
    await new Promise((r) => setTimeout(r, 5000));
  } finally {
    await session.end({ timeout: 5 });
    await work.end({ timeout: 5 });
  }
}
if (!checked) {
  console.error("The role could not connect through the pooler; nothing was written.");
  process.exit(1);
}

const localFile = value("--local-file");
if (localFile) {
  const name = value("--env-name") ?? "DATABASE_URL";
  const line = `${name}=${urlFor(transactionUrl)}`;
  const before = fs.existsSync(localFile) ? fs.readFileSync(localFile, "utf8").split(/\r?\n/u) : [];
  const kept = before.filter(
    (l) => !l.startsWith(`${name}=`) && !(l === "" && before.indexOf(l) === before.length - 1),
  );
  fs.writeFileSync(localFile, `${[...kept, line].join("\n")}\n`, { mode: 0o600 });
  console.log(`Wrote ${name} for ${role} (transaction pooler) to ${localFile}.`);
}

const sshTarget = value("--ssh");
if (sshTarget) {
  const key = (value("--ssh-key") ?? "").replace(/^~/u, os.homedir());
  const remoteFile = value("--remote-file");
  if (!remoteFile || !/^\/[\w./-]+$/u.test(remoteFile)) throw new Error("--remote-file must be an absolute path.");
  const body = `DATABASE_URL=${urlFor(transactionUrl)}\nDATABASE_SESSION_URL=${urlFor(adminUrl)}\n`;
  // The remote side writes the file with umask 077 through tee, from ssh's input; nothing is echoed.
  await new Promise((resolve, reject) => {
    const child = spawn("ssh", ["-i", key, "-o", "BatchMode=yes", sshTarget, "umask 077 && tee " + remoteFile], {
      stdio: ["pipe", "ignore", "inherit"],
    });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`ssh exited with ${code}`))));
    child.stdin.end(body);
  });
  console.log(`Wrote DATABASE_URL and DATABASE_SESSION_URL for ${role} to ${sshTarget}:${remoteFile} (mode 600).`);
}
