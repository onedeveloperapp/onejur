#!/usr/bin/env node
/**
 * Prepares the shared VPS from this machine (docs/PLANO.md 3.1 and 4.5), as root by SSH key, with the files of one
 * commit of the repository (origin/main unless --ref says otherwise) and never a file of the working tree:
 *
 *   node scripts/vps/preparar.mjs --host 187.53.106.93 [--key ~/.ssh/one_vps] [--ref origin/main] [--env dev]
 *     [--steps base,projeto,onejur,segredos,cofre,ia,origem,chave-ci,entrega]
 *
 * base      the shared base (infra/vps/preparar.sh base): updates, SSH by key only, the firewall, Docker without root
 * projeto   the user onejur with its own Docker without root (preparar.sh projeto onejur)
 * onejur    /opt/onejur/<env> with receber.sh and the compose file, installed only when their hashes match the commit's
 * segredos  the worker's database login made or rotated (scripts/db/papel-login.mjs), then SUPABASE_URL and the S3 key
 *           of apps/web/.env.local added to worker.env (mode 600, the user onejur's), through ssh's input
 * cofre     the vault's key of the environment (VAULT_KEYS, parity ID-058): made in apps/web/.env.local when it has
 *           none, then written over the line of worker.env, so the app and the worker open the same seals; a new
 *           worker reads it at its next delivery. Also, once, the court logins' pair (ID-060): the public half to
 *           apps/web/.env.local, the private half to navegador.env, for OneJur's browser alone
 * ia        the AI providers of the development worker: ANTHROPIC_API_KEY and GEMINI_API_KEY from apps/web/.env.local
 *           where it has them (or from the dotenv file --keys-from names, such as one `vercel env pull` wrote, read by
 *           name and never printed), always with AI_FAKE_PROVIDER=1, the stand-in that answers only the firms whose
 *           simulators the operator keeps on (the user, 2026-12-16); the lines written over worker.env's, then the
 *           worker recreated to read them
 * aviso     the browser's notices (parity AT-054): the application server's VAPID pair of development, made once in
 *           apps/web/.env.local when it has none (the public half the browser subscribes with, the private half the
 *           worker signs with), and VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT written over worker.env's
 *           lines, then the worker recreated. Staging and production get pairs of their own in F9
 * origem    the address of the app (APP_ORIGIN of apps/web/.env.local), written over worker.env's line, then the worker
 *           recreated: what OneJur issues prints it with the code to check (parity CA-058) and the e-mails link to it.
 *           In development it is the machine's own server, where the walks run
 * copias    the copies (the lane copias, worker/copias.ts; docs/PLANO.md 4.8): their image built as onejur from
 *           infra/copias/Dockerfile (checked by its hash), copias.env refreshed on the server with the lines of worker.env
 *           it needs (the worker's database login, the store's S3 key), its own lines kept (DUMP_DATABASE_URL, BACKUP_*,
 *           SUPABASE_SECRET_KEY for the project's metrics,
 *           which the user writes there: the owner's bucket and keys, D46), then the service started; nothing of it
 *           passes through this machine
 * whatsapp  WhatsApp Web through OpenWA (the user, 2026-12-15, for the pilot): openwa.env made on the server with a key of
 *           its own (API_MASTER_KEY, made there once and kept), and the worker's OPENWA_URL, OPENWA_API_KEY (the same key),
 *           OPENWA_WEBHOOK_URL (its ingress, http://worker:8790/openwa) and OPENWA_WEBHOOK_SECRET (made there once and
 *           kept) written over worker.env's lines; then OpenWA started and the worker recreated. No value passes through
 *           this machine; the names alone come back
 * navegador OneJur's browser (the lane browser, worker/navegador.ts): navegador.env made on the server from its own
 *           COURT_LOGIN_KEYS and the lines of worker.env it needs (the database's login, the store, the AI), copied there
 *           and never through this machine, then the service started; run after cofre and before entrega
 * chave-ci  a new deploy key for the CI's dev job, its public half bound to `receber.sh <env>` for onejur, its private
 *           half and the server's host key written to the repository's secrets, then the private half deleted here
 * entrega   the worker of the commit built here and delivered through receber.sh, as the dev job does after a push
 *
 * Nothing it prints holds a credential: values go to the server and to GitHub through standard input only.
 */
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT } from "../db/lib.mjs";
import { readEnv } from "../medidas/env.mjs";

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const host = value("--host");
const key = value("--key", "~/.ssh/one_vps").replace(/^~/u, os.homedir());
const ref = value("--ref", "origin/main");
const env = value("--env", "dev");
const REPO = "onedeveloperapp/onejur";
const ALL = [
  "base",
  "projeto",
  "onejur",
  "segredos",
  "cofre",
  "ia",
  "aviso",
  "origem",
  "whatsapp",
  "navegador",
  "copias",
  "chave-ci",
  "entrega",
];
const steps = value("--steps", ALL.join(",")).split(",");

if (!host || !/^[\w.-]+$/u.test(host)) fail("--host is the server's address.");
if (!["dev", "staging", "prod"].includes(env)) fail("--env is dev, staging or prod.");
if (steps.some((s) => !ALL.includes(s))) fail(`--steps takes ${ALL.join(", ")}.`);
if (env !== "dev" && steps.some((s) => s === "chave-ci" || s === "entrega"))
  fail("Only dev has a CI job that delivers; staging and production are delivered by the flow (F9).");

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** Runs a command, feeding it `input`; resolves with its output, or fails with its own words (no input echoed). */
function run(command, argv, { input, quiet = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, argv, { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk) => {
      out += chunk;
      if (!quiet) process.stdout.write(chunk);
    });
    child.stderr.on("data", (chunk) => {
      err += chunk;
      if (!quiet) process.stderr.write(chunk);
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${command} exited with ${code}${quiet ? `: ${err.trim()}` : ""}`)),
    );
    child.stdin.end(input ?? "");
  });
}

const ssh = (remote, input, options) =>
  run("ssh", ["-i", key, "-o", "BatchMode=yes", `root@${host}`, remote], { input, ...options });

/** The bytes of a file at the commit, never the working tree's. */
function atRef(file) {
  const shown = spawnSync("git", ["show", `${ref}:${file}`], { cwd: ROOT, maxBuffer: 1 << 24 });
  if (shown.status !== 0) fail(`${file} is not in ${ref}: commit it first.`);
  return shown.stdout;
}
const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

const commit = spawnSync("git", ["rev-parse", ref], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
console.log(`Preparing ${host} (${env}) from ${ref} ${commit.slice(0, 8)}: ${steps.join(", ")}.`);

const files = {
  "preparar.sh": atRef("infra/vps/preparar.sh"),
  "receber.sh": atRef("infra/receber.sh"),
  "compose.yml": atRef(`infra/${env}/compose.yml`),
  ...(steps.includes("copias") ? { "copias.Dockerfile": atRef("infra/copias/Dockerfile") } : {}),
};

// The files go to a folder of root's, whole, before anything runs: a script read from ssh's input would lose its
// own text to the first command that reads standard input.
const staging = fs.mkdtempSync(path.join(os.tmpdir(), "preparar-"));
for (const [name, bytes] of Object.entries(files)) fs.writeFileSync(path.join(staging, name), bytes);
const tar = spawnSync("tar", ["-C", staging, "-cf", "-", ...Object.keys(files)], { maxBuffer: 1 << 24 });
fs.rmSync(staging, { recursive: true, force: true });
if (tar.status !== 0) fail("tar failed.");
await ssh("rm -rf /root/preparar && install -d -m 700 /root/preparar && tar -C /root/preparar -xf -", tar.stdout);
const remote = (step) => ssh(`bash /root/preparar/preparar.sh ${step} </dev/null`);

if (steps.includes("base")) await remote("base");
if (steps.includes("projeto")) await remote("projeto onejur");
if (steps.includes("onejur"))
  await remote(`onejur ${env} /root/preparar ${sha256(files["receber.sh"])} ${sha256(files["compose.yml"])}`);

const envFile = `/opt/onejur/${env}/worker.env`;
if (steps.includes("segredos")) {
  if (env !== "dev") fail("The keys of staging and production are not in apps/web/.env.local: F9 brings them.");
  await run(process.execPath, [
    path.join(ROOT, "scripts", "db", "papel-login.mjs"),
    "--role",
    "worker_login",
    "--member",
    "app_worker",
    "--ssh",
    `root@${host}`,
    "--ssh-key",
    key,
    "--remote-file",
    envFile,
  ]);
  const more = ["SUPABASE_URL", "STORAGE_S3_KEY_ID", "STORAGE_S3_SECRET"].map((name) => `${name}=${readEnv(name)}`);
  await ssh(
    `umask 077 && cat >> ${envFile} && chown onejur:onejur ${envFile} && chmod 600 ${envFile} && cut -d= -f1 ${envFile} | tr '\\n' ' '`,
    more.join("\n") + "\n",
    { quiet: true },
  ).then((names) => console.log(`worker.env holds ${names.trim()}.`));
}

if (steps.includes("cofre")) {
  if (env !== "dev") fail("The vault's keys of staging and production are made apart: F9 brings them.");
  let keys;
  try {
    keys = readEnv("VAULT_KEYS");
  } catch {
    keys = `1:${crypto.randomBytes(32).toString("base64")}`;
    const local = path.join(ROOT, "apps", "web", ".env.local");
    const text = fs.readFileSync(local, "utf8");
    fs.appendFileSync(local, `${text.endsWith("\n") ? "" : "\n"}VAULT_KEYS=${keys}\n`);
    console.log("cofre: a new VAULT_KEYS was written to apps/web/.env.local.");
  }
  await ssh(
    `umask 077 && f=${envFile} && { grep -v '^VAULT_KEYS=' "$f" || true; cat; } > "$f.next" && ` +
      `chown onejur:onejur "$f.next" && chmod 600 "$f.next" && mv "$f.next" "$f" && cut -d= -f1 "$f" | tr '\\n' ' '`,
    `VAULT_KEYS=${keys}\n`,
    { quiet: true },
  ).then((names) => console.log(`worker.env holds ${names.trim()}.`));

  // The court logins' pair (custody 2, parity ID-060): the public half seals in the app (COURT_LOGIN_PUBLIC_KEYS in
  // apps/web/.env.local), the private half opens in OneJur's browser alone (COURT_LOGIN_KEYS in navegador.env, which
  // the worker's own process never reads). Made once: a pair already in .env.local is never replaced here, since a new
  // private half would leave every login sealed before it unopened.
  let courtPublic = null;
  try {
    courtPublic = readEnv("COURT_LOGIN_PUBLIC_KEYS");
  } catch {
    // none yet
  }
  if (courtPublic) {
    console.log("cofre: COURT_LOGIN_PUBLIC_KEYS is already in apps/web/.env.local; navegador.env is left as it is.");
  } else {
    const pair = crypto.generateKeyPairSync("x25519");
    const raw = (k, type) => k.export({ format: "der", type }).subarray(-32).toString("base64");
    const browserFile = `/opt/onejur/${env}/navegador.env`;
    // The private half reaches the server first: a public half with no private one would seal logins nothing opens.
    await ssh(
      `umask 077 && f=${browserFile} && touch "$f" && { grep -v '^COURT_LOGIN_KEYS=' "$f" || true; cat; } > "$f.next" && ` +
        `chown onejur:onejur "$f.next" && chmod 600 "$f.next" && mv "$f.next" "$f" && cut -d= -f1 "$f" | tr '\\n' ' '`,
      `COURT_LOGIN_KEYS=1:${raw(pair.privateKey, "pkcs8")}\n`,
      { quiet: true },
    ).then((names) => console.log(`cofre: a court pair was made; navegador.env holds ${names.trim()}.`));
    const local = path.join(ROOT, "apps", "web", ".env.local");
    const text = fs.readFileSync(local, "utf8");
    fs.appendFileSync(
      local,
      `${text.endsWith("\n") ? "" : "\n"}COURT_LOGIN_PUBLIC_KEYS=1:${raw(pair.publicKey, "spki")}\n`,
    );
  }
}

if (steps.includes("ia")) {
  if (env !== "dev") fail("The AI keys of staging and production are given by the owner: F9 brings them.");
  const from = value("--keys-from");
  const fromFile = (name) => {
    const line = fs
      .readFileSync(from, "utf8")
      .split(/\r?\n/u)
      .find((l) => l.trim().startsWith(`${name}=`));
    return line
      ? line
          .slice(line.indexOf("=") + 1)
          .trim()
          .replace(/^["']|["']$/gu, "")
      : "";
  };
  const keys = ["ANTHROPIC_API_KEY", "GEMINI_API_KEY"]
    .map((name) => {
      try {
        return [name, from ? fromFile(name) : readEnv(name)];
      } catch {
        return [name, ""];
      }
    })
    .filter(([, v]) => v);
  // The stand-in stays beside the keys: it answers only a firm whose simulators the operator keeps on.
  const lines = [...keys.map(([name, v]) => `${name}=${v}`), "AI_FAKE_PROVIDER=1"];
  await ssh(
    `umask 077 && f=${envFile} && { grep -vE '^(ANTHROPIC_API_KEY|GEMINI_API_KEY|AI_FAKE_PROVIDER)=' "$f" || true; cat; } > "$f.next" && ` +
      `chown onejur:onejur "$f.next" && chmod 600 "$f.next" && mv "$f.next" "$f" && ` +
      `cd /opt/onejur/${env} && uid=$(id -u onejur) && runuser -u onejur -- env HOME=/home/onejur XDG_RUNTIME_DIR=/run/user/$uid ` +
      `docker compose --project-directory /opt/onejur/${env} -f /opt/onejur/${env}/compose.yml up -d --no-deps --force-recreate worker >/dev/null 2>&1 && ` +
      `cut -d= -f1 "$f" | tr '\\n' ' '`,
    lines.join("\n") + "\n",
    { quiet: true },
  ).then((names) =>
    console.log(
      `ia: ${keys.length ? `${keys.map(([n]) => n).join(" and ")}, and the stand-in for the simulated firms` : "the stand-in"}; worker.env holds ${names.trim()}; the worker was recreated.`,
    ),
  );
}

if (steps.includes("aviso")) {
  if (env !== "dev") fail("The VAPID pairs of staging and production are made apart: F9 brings them.");
  const local = path.join(ROOT, "apps", "web", ".env.local");
  let pub;
  let priv;
  try {
    pub = readEnv("VAPID_PUBLIC_KEY");
    priv = readEnv("VAPID_PRIVATE_KEY");
  } catch {
    pub = undefined;
  }
  if (!pub || !priv) {
    // P-256: the public half uncompressed (0x04, x, y), the private half raw, both in base64url (RFC 8292).
    const pair = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const jwk = pair.privateKey.export({ format: "jwk" });
    pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")]).toString(
      "base64url",
    );
    priv = jwk.d;
    const text = fs.readFileSync(local, "utf8");
    fs.appendFileSync(local, `${text.endsWith("\n") ? "" : "\n"}VAPID_PUBLIC_KEY=${pub}\nVAPID_PRIVATE_KEY=${priv}\n`);
    console.log("aviso: a VAPID pair of development was written to apps/web/.env.local.");
  }
  let subject = "mailto:avisos@onejur.invalid";
  try {
    subject = readEnv("VAPID_SUBJECT");
  } catch {
    // the development subject: the push services only ask for a mailto: or an https: address
  }
  await ssh(
    `umask 077 && f=${envFile} && { grep -vE '^(VAPID_PUBLIC_KEY|VAPID_PRIVATE_KEY|VAPID_SUBJECT)=' "$f" || true; cat; } > "$f.next" && ` +
      `chown onejur:onejur "$f.next" && chmod 600 "$f.next" && mv "$f.next" "$f" && ` +
      `cd /opt/onejur/${env} && uid=$(id -u onejur) && runuser -u onejur -- env HOME=/home/onejur XDG_RUNTIME_DIR=/run/user/$uid ` +
      `docker compose --project-directory /opt/onejur/${env} -f /opt/onejur/${env}/compose.yml up -d --no-deps --force-recreate worker >/dev/null 2>&1 && ` +
      `cut -d= -f1 "$f" | tr '\\n' ' '`,
    `VAPID_PUBLIC_KEY=${pub}\nVAPID_PRIVATE_KEY=${priv}\nVAPID_SUBJECT=${subject}\n`,
    { quiet: true },
  ).then((names) => console.log(`aviso: worker.env holds ${names.trim()}; the worker was recreated.`));
}

if (steps.includes("origem")) {
  if (env !== "dev") fail("The address of staging and production is the project's domain: F9 brings it.");
  const origin = readEnv("APP_ORIGIN").replace(/\/+$/u, "");
  if (!/^https?:\/\/[\w.-]+(:\d+)?$/u.test(origin))
    fail("APP_ORIGIN is an address with no path, as http://localhost:3201.");
  await ssh(
    `umask 077 && f=${envFile} && { grep -v '^APP_ORIGIN=' "$f" || true; cat; } > "$f.next" && ` +
      `chown onejur:onejur "$f.next" && chmod 600 "$f.next" && mv "$f.next" "$f" && ` +
      `cd /opt/onejur/${env} && uid=$(id -u onejur) && runuser -u onejur -- env HOME=/home/onejur XDG_RUNTIME_DIR=/run/user/$uid ` +
      `docker compose --project-directory /opt/onejur/${env} -f /opt/onejur/${env}/compose.yml up -d --no-deps --force-recreate worker >/dev/null 2>&1 && ` +
      `cut -d= -f1 "$f" | tr '\\n' ' '`,
    `APP_ORIGIN=${origin}\n`,
    { quiet: true },
  ).then((names) => console.log(`origem: ${origin}; worker.env holds ${names.trim()}; the worker was recreated.`));
}

if (steps.includes("whatsapp")) {
  // OpenWA's key and the webhook's secret are made on the server, once, and kept: a session linked by a QR stays linked
  // to the key it was made under. Nothing of them passes through this machine; the names alone come back.
  const dir = `/opt/onejur/${env}`;
  const asOnejur = "uid=$(id -u onejur) && runuser -u onejur -- env HOME=/home/onejur XDG_RUNTIME_DIR=/run/user/$uid";
  await ssh(
    `umask 077 && cd ${dir} && ` +
      `if ! grep -qs '^API_MASTER_KEY=' openwa.env; then ` +
      `printf 'API_MASTER_KEY=%s\n' "$(openssl rand -hex 32)" > openwa.env.next && ` +
      `chown onejur:onejur openwa.env.next && chmod 600 openwa.env.next && mv openwa.env.next openwa.env; fi && ` +
      `k="$(sed -n 's/^API_MASTER_KEY=//p' openwa.env)" && s="$(sed -n 's/^OPENWA_WEBHOOK_SECRET=//p' worker.env)" && ` +
      `{ [ -n "$s" ] || s="$(openssl rand -hex 32)"; } && ` +
      `{ grep -Ev '^OPENWA_(URL|API_KEY|WEBHOOK_URL|WEBHOOK_SECRET)=' worker.env || true; ` +
      `printf 'OPENWA_URL=http://openwa:2785\nOPENWA_API_KEY=%s\nOPENWA_WEBHOOK_URL=http://worker:8790/openwa\nOPENWA_WEBHOOK_SECRET=%s\n' "$k" "$s"; } ` +
      `> worker.env.next && chown onejur:onejur worker.env.next && chmod 600 worker.env.next && mv worker.env.next worker.env && ` +
      `${asOnejur} docker compose --project-directory ${dir} -f ${dir}/compose.yml up -d --no-deps openwa >/dev/null 2>&1 && ` +
      `${asOnejur} docker compose --project-directory ${dir} -f ${dir}/compose.yml up -d --no-deps --force-recreate worker >/dev/null 2>&1; ` +
      `echo "openwa.env: $(cut -d= -f1 openwa.env | tr '\n' ' ')· worker.env: $(cut -d= -f1 worker.env | grep '^OPENWA_' | tr '\n' ' ')"`,
    "",
    { quiet: true },
  ).then((names) => console.log(`whatsapp: ${names.trim()}; OpenWA started and the worker recreated.`));
}

if (steps.includes("navegador")) {
  // The browser's environment on the server: its own court keys kept, and from worker.env only what it uses. Nothing of
  // it passes through this machine; the names alone come back.
  const dir = `/opt/onejur/${env}`;
  await ssh(
    `umask 077 && cd ${dir} && test -f navegador.env && ` +
      `{ grep '^COURT_LOGIN_KEYS=' navegador.env; ` +
      `grep -E '^(DATABASE_URL|DATABASE_SESSION_URL|DATABASE_SSL|SUPABASE_URL|STORAGE_S3_[A-Z_]+|ANTHROPIC_API_KEY|GEMINI_API_KEY|AI_FAKE_PROVIDER)=' worker.env; } ` +
      `> navegador.env.next && chown onejur:onejur navegador.env.next && chmod 600 navegador.env.next && ` +
      `mv navegador.env.next navegador.env && uid=$(id -u onejur) && ` +
      `runuser -u onejur -- env HOME=/home/onejur XDG_RUNTIME_DIR=/run/user/$uid ` +
      `docker compose --project-directory ${dir} -f ${dir}/compose.yml up -d --no-deps --force-recreate navegador >/dev/null 2>&1; ` +
      `cut -d= -f1 navegador.env | tr '\\n' ' '`,
    "",
    { quiet: true },
  ).then((names) => console.log(`navegador: navegador.env holds ${names.trim()}; the service was started.`));
}

if (steps.includes("copias")) {
  // The image first, as onejur, from the Dockerfile of the commit read on its input (it copies nothing in), then
  // copias.env: its own lines kept, the shared ones taken from worker.env; the service starts only once copias.env holds
  // the owner's lines (receber.sh does the same).
  const dir = `/opt/onejur/${env}`;
  const want = sha256(files["copias.Dockerfile"]);
  const asOnejur = "uid=$(id -u onejur) && runuser -u onejur -- env HOME=/home/onejur XDG_RUNTIME_DIR=/run/user/$uid";
  await ssh(
    `[ "$(sha256sum /root/preparar/copias.Dockerfile | cut -d' ' -f1)" = "${want}" ] && ` +
      `${asOnejur} docker build -q -t copias:pg17.1 - < /root/preparar/copias.Dockerfile >/dev/null && echo built`,
    "",
    { quiet: true },
  ).then((out) => console.log(`copias: the image ${out.trim() === "built" ? "was built" : "did not build"}.`));
  await ssh(
    `umask 077 && cd ${dir} && touch copias.env && ` +
      `{ grep -E '^(DUMP_DATABASE_URL|BACKUP_[A-Z_]+|PG_BIN|COPIAS_[A-Z_]+|SUPABASE_SECRET_KEY)=' copias.env; ` +
      `grep -E '^(DATABASE_URL|DATABASE_SESSION_URL|DATABASE_SSL|SUPABASE_URL|STORAGE_S3_[A-Z_]+)=' worker.env; } ` +
      `> copias.env.next && chown onejur:onejur copias.env.next && chmod 600 copias.env.next && ` +
      `mv copias.env.next copias.env && ` +
      `if grep -q '^DUMP_DATABASE_URL=' copias.env && grep -q '^BACKUP_S3_KEY_ID=' copias.env; then ` +
      `${asOnejur} docker compose --project-directory ${dir} -f ${dir}/compose.yml up -d --no-deps --force-recreate copias >/dev/null 2>&1; fi; ` +
      `cut -d= -f1 copias.env | tr '\\n' ' '`,
    "",
    { quiet: true },
  ).then((names) => console.log(`copias: copias.env holds ${names.trim()}.`));
}

if (steps.includes("chave-ci")) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "chave-ci-"));
  const file = path.join(folder, "deploy");
  try {
    await run("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", `onejur-ci-${env}`, "-f", file], { quiet: true });
    const line = `restrict,command="/opt/onejur/receber.sh ${env}" ${fs.readFileSync(`${file}.pub`, "utf8").trim()}`;
    // Only this environment's CI line is replaced; any other key of onejur stays.
    await ssh(
      `f=/home/onejur/.ssh/authorized_keys; grep -v 'onejur-ci-${env}$' "$f" > "$f.next" || true; cat >> "$f.next"; ` +
        `chown onejur:onejur "$f.next"; chmod 600 "$f.next"; mv "$f.next" "$f"`,
      line + "\n",
      { quiet: true },
    );
    await run("gh", ["secret", "set", "VPS_DEV_DEPLOY_KEY", "-R", REPO], { input: fs.readFileSync(file), quiet: true });
    const known = spawnSync("ssh-keygen", ["-F", host], { encoding: "utf8" })
      .stdout.split("\n")
      .filter((l) => l && !l.startsWith("#"));
    if (!known.length) fail(`${host} is not in this machine's known_hosts: connect to it once first.`);
    await run("gh", ["secret", "set", "VPS_KNOWN_HOSTS", "-R", REPO], { input: known.join("\n") + "\n", quiet: true });
    console.log(`chave-ci: a new deploy key for onejur-ci-${env}, VPS_DEV_DEPLOY_KEY and VPS_KNOWN_HOSTS set.`);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

if (steps.includes("entrega")) {
  const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
  if (head !== commit)
    fail(`entrega builds the working tree's HEAD (${head.slice(0, 8)}): pass --ref HEAD or check out ${ref}.`);
  await run(process.execPath, [path.join(ROOT, "apps", "web", "worker", "build.mjs")]);
  const dist = path.join(ROOT, "apps", "web", "dist", "worker");
  const pack = spawnSync(
    "tar",
    [
      "-C",
      dist,
      "-cf",
      "-",
      "main.mjs",
      "main.mjs.map",
      "navegador.mjs",
      "navegador.mjs.map",
      "copias.mjs",
      "copias.mjs.map",
      "render.mjs",
      "render.mjs.map",
      "pagina.js",
      "manifest.json",
    ],
    // Five bundles with their maps (the Artes' joined in F12) pass 64 MB.
    { maxBuffer: 1 << 28 },
  );
  if (pack.status !== 0) fail("the worker's package could not be made.");
  await ssh(`runuser -u onejur -- /opt/onejur/receber.sh ${env}`, pack.stdout);
}

await ssh("rm -rf /root/preparar", "", { quiet: true });
console.log("Done.");
