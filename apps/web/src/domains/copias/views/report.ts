// What the copies' console says of each copy and each drill (parity OP-033, OP-034; operador-plataforma 1.I): pure, so
// the words of a run and of a drill's report are tested apart from the page. A drill says in words what passed and,
// always, what a restore by such a copy costs the firms and the people (docs/PLANO.md 4.8).
import { t, has } from "./words.ts";

export type RunState = "running" | "done" | "failed";
export type DrillState = "running" | "passed" | "failed";

export interface DumpRun {
  id: number;
  state: RunState;
  started_at: string;
  finished_at: string | null;
  bytes: number | null;
  sha256: string | null;
  tables: number | null;
  code: string | null;
  removed_at: string | null;
  asked: boolean;
}

export interface FilesRun {
  id: number;
  state: RunState;
  started_at: string;
  finished_at: string | null;
  bytes: number | null;
  code: string | null;
  counts: { copied?: number; removed?: number; missing?: number; more?: boolean } | null;
}

export interface Isolation {
  ok: boolean;
  firms: number;
  tables: number;
  closed: number;
  leaks: string[];
  failed: string[];
}

export interface Drill {
  id: number;
  state: DrillState;
  started_at: string;
  finished_at: string | null;
  dump_at: string | null;
  storage: "memory" | "disk" | null;
  tables_expected: number | null;
  tables_restored: number | null;
  restore_errors: number | null;
  isolation: Isolation | null;
  erasures_replayed: number | null;
  report: string | null;
}

export interface BackupsConsole {
  keep_nights: number;
  process_at: string | null;
  schedules: { kind: string; enabled: boolean; next_run: string }[];
  queued: { kind: string; state: "queued" | "running"; since: string; run_at: string }[];
  dumps: DumpRun[];
  files: FilesRun[];
  kept_files: number;
  drills: Drill[];
  erasures_waiting: number;
}

/** A size in the units a person reads: bytes, kB, MB or GB, with a comma. */
export function sizeOf(bytes: number | null): string | null {
  if (bytes === null || !Number.isFinite(bytes)) return null;
  const units = ["B", "kB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const shown = unit === 0 ? String(value) : value.toFixed(value >= 100 ? 0 : 1).replace(".", ",");
  return `${shown} ${units[unit]}`;
}

/** The words of a drill's report code, or the code itself in a sentence. */
export function reportWords(code: string | null): string | null {
  if (!code) return null;
  const key = `report.${code}`;
  return has(key) ? t(key) : t("report.other", { code });
}

/** Whether the copies' process beat in the last 15 minutes. */
export function processUp(at: string | null, now = Date.now()): boolean {
  return at !== null && now - Date.parse(at) < 15 * 60 * 1000;
}

const list = (names: readonly string[]): string =>
  names.length > 5 ? `${names.slice(0, 5).join(", ")} e mais ${names.length - 5}` : names.join(", ");

/** The lines of a drill, in the order they happened: what was restored and where, the erasures, what came back. */
export function drillLines(drill: Drill, when: (at: string) => string): string[] {
  const lines: string[] = [];
  if (drill.dump_at)
    lines.push(
      t("drills.dump", {
        time: when(drill.dump_at),
        where: t(drill.storage === "disk" ? "drills.where.disk" : "drills.where.memory"),
      }),
    );
  if (drill.erasures_replayed !== null)
    lines.push(
      drill.erasures_replayed > 0
        ? t("drills.erasures", { count: drill.erasures_replayed })
        : t("drills.erasures_none"),
    );
  if (drill.tables_restored !== null)
    lines.push(
      drill.tables_expected
        ? t("drills.tables", { restored: drill.tables_restored, expected: drill.tables_expected })
        : t("drills.tables_some", { restored: drill.tables_restored }),
    );
  const iso = drill.isolation;
  if (iso) {
    if (iso.leaks.length) lines.push(t("drills.isolation_leak", { count: iso.leaks.length, tables: list(iso.leaks) }));
    if (iso.failed.length)
      lines.push(t("drills.isolation_error", { count: iso.failed.length, tables: list(iso.failed) }));
    if (!iso.leaks.length && !iso.failed.length)
      lines.push(t("drills.isolation_ok", { tables: iso.tables, firms: iso.firms }));
    if (iso.closed > 0) lines.push(t("drills.isolation_closed", { count: iso.closed }));
  }
  if (drill.restore_errors) lines.push(t("drills.restore_errors", { count: drill.restore_errors }));
  return lines;
}
