// Measure 14 (docs/PLANO.md 13): the memory one worktree takes on this machine, with `next dev`, the embedded
// Postgres and the typecheck running together, while the other sessions stay open. It answers how many sessions fit
// (U6). Windows only (the machine it measures), inside the embedded runner, which keeps the server up:
//
//   node scripts/db/embedded.mjs --no-tests --then "node scripts/medidas/memoria-worktree.mjs"
//
// It samples every process of this worktree (its own children, and the postgres processes of its data folder) every
// 500 ms through Win32_Process, and prints the peaks by group and the machine's free memory at its lowest.
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = path.join(ROOT, ".cache", "db-embedded").toLowerCase();
const PORT = Number(process.env.MEDIDA_PORT ?? 3200);
if (process.platform !== "win32") {
  console.error("A medida 14 lê os processos pelo Win32_Process: só nesta máquina, em Windows.");
  process.exit(1);
}

const QUERY =
  "$p = Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine,WorkingSetSize; " +
  "$o = Get-CimInstance Win32_OperatingSystem; " +
  "@{ processes = $p; freeKb = $o.FreePhysicalMemory; totalKb = $o.TotalVisibleMemorySize } | ConvertTo-Json -Depth 3 -Compress";

function snapshot() {
  const out = spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", QUERY], { encoding: "utf8" });
  const data = JSON.parse(out.stdout);
  return { processes: data.processes, freeMb: data.freeKb / 1024, totalMb: data.totalKb / 1024 };
}

/** This worktree's processes by group: the database, the dev server, the typecheck. */
function groups({ processes }) {
  const children = new Map();
  for (const p of processes) children.set(p.ParentProcessId, [...(children.get(p.ParentProcessId) ?? []), p]);
  const mine = new Map();
  const walk = (pid, group) => {
    for (const child of children.get(pid) ?? []) {
      mine.set(child.ProcessId, { ...child, group });
      walk(child.ProcessId, group);
    }
  };
  for (const [pid, group] of running) {
    mine.set(pid, { ...processes.find((p) => p.ProcessId === pid), group });
    walk(pid, group);
  }
  for (const p of processes) {
    if (/postgres/iu.test(p.Name ?? "") && (p.CommandLine ?? "").toLowerCase().includes(DATA)) {
      mine.set(p.ProcessId, { ...p, group: "postgres" });
      walk(p.ProcessId, "postgres");
    }
  }
  const sums = {};
  for (const p of mine.values())
    if (p?.WorkingSetSize) sums[p.group] = (sums[p.group] ?? 0) + p.WorkingSetSize / 2 ** 20;
  return sums;
}

const running = new Map();
const peaks = {};
let peakTotal = 0;
let lowestFree = Infinity;
let totalMb = 0;
let samples = 0;

function sample(phase) {
  const snap = snapshot();
  totalMb = snap.totalMb;
  lowestFree = Math.min(lowestFree, snap.freeMb);
  const sums = groups(snap);
  const total = Object.values(sums).reduce((a, b) => a + b, 0);
  for (const [group, mb] of Object.entries(sums)) peaks[group] = Math.max(peaks[group] ?? 0, mb);
  if (total > peakTotal) peakTotal = total;
  samples += 1;
  return { phase, total, sums, freeMb: snap.freeMb };
}

function start(group, command, args, cwd) {
  const child = spawn(command, args, { cwd, stdio: ["ignore", "pipe", "pipe"], shell: false, env: process.env });
  running.set(child.pid, group);
  return child;
}

function stop(child) {
  if (child.exitCode === null) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  running.delete(child.pid);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(predicate, ms, phase) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    sample(phase);
    if (await predicate()) return true;
    await sleep(500);
  }
  return false;
}

const reached = async (route) => {
  try {
    const response = await fetch(`http://127.0.0.1:${PORT}${route}`, { redirect: "manual" });
    return response.status < 500;
  } catch {
    return false;
  }
};

const node = process.execPath;
const baseline = sample("o banco sozinho");
console.log(
  `Memória total ${Math.round(totalMb)} MB, livre ${Math.round(baseline.freeMb)} MB; o banco ocioso ` +
    `${Math.round(baseline.sums.postgres ?? 0)} MB.`,
);

const dev = start(
  "next dev",
  node,
  [path.join(ROOT, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", String(PORT)],
  path.join(ROOT, "apps", "web"),
);
try {
  if (!(await until(() => reached("/"), 120_000, "next dev subindo")))
    throw new Error("next dev não respondeu em 2 minutos");
  for (const route of ["/", "/entrar", "/sessao", "/inicio"])
    await until(() => reached(route), 60_000, `compilando ${route}`);
  const afterDev = sample("next dev com as rotas compiladas");
  const tsc = start(
    "tsc",
    node,
    [
      path.join(ROOT, "node_modules", "typescript-native", "bin", "tsc"),
      "-p",
      "apps/web/tsconfig.json",
      "--extendedDiagnostics",
    ],
    ROOT,
  );
  let tscOut = "";
  tsc.stdout.on("data", (chunk) => (tscOut += chunk));
  await until(async () => tsc.exitCode !== null, 120_000, "tsc ao lado do next dev");
  stop(tsc);
  // tsc 7 ends in about a second, between two samples: its own count of the memory it used is the measure.
  const used = /Memory used:\s+(\d+)K/u.exec(tscOut);
  if (used) peaks.tsc = Math.max(peaks.tsc ?? 0, Number(used[1]) / 1024);
  for (let i = 0; i < 6; i++) {
    sample("depois do tsc");
    await sleep(500);
  }
  console.log(
    `next dev com as rotas compiladas: ${Math.round(afterDev.total)} MB da worktree; o tsc, pela própria conta, ` +
      `${Math.round(peaks.tsc ?? 0)} MB.`,
  );
} finally {
  stop(dev);
}

console.log(`Amostras: ${samples}. Picos por grupo (MB):`);
for (const [group, mb] of Object.entries(peaks)) console.log(`  ${group}: ${Math.round(mb)}`);
console.log(
  `Pico amostrado da worktree: ${Math.round(peakTotal)} MB, mais o tsc quando ele cai entre duas amostras; ` +
    `a memória livre da máquina chegou a ${Math.round(lowestFree)} MB.`,
);
