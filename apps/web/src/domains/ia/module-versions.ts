// The versions of each module, for the operator (parity IA-025, IA-031): the database's answer read into types, the
// latest published version, and what changed from one manifest to another, which the next version would publish.
// Pure: admin.module_versions() answers; this file reads it and compares two manifests.

export interface ModuleManifest {
  /** The documents by problem (F3 fills them); compared key by key. */
  documents: Record<string, unknown>;
  /** The id of the version of instructions each task the module pins reads. */
  prompts: Record<string, string>;
  /** The platform's piece models (F5 fills them); compared key by key. */
  pieces: Record<string, unknown>;
}

export type ModuleVersionStatus = "draft" | "published" | "withdrawn";

export interface ModuleVersionRow {
  id: string;
  version: number;
  status: ModuleVersionStatus;
  note: string;
  manifest: ModuleManifest;
  withdrawReason: string | null;
  createdAt: string | null;
  createdByName: string | null;
  publishedAt: string | null;
  withdrawnAt: string | null;
}

/** A version of instructions a manifest names: its task, its number, and whether it was written for the module. */
export interface PromptLabel {
  task: string;
  version: number;
  module: boolean;
}

export interface ModuleVersions {
  key: string;
  name: string;
  state: "available" | "coming_soon";
  tasks: { key: string; name: string }[];
  now: ModuleManifest;
  versions: ModuleVersionRow[];
  prompts: Record<string, PromptLabel>;
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const text = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);

export function readManifest(raw: unknown): ModuleManifest {
  const manifest = record(raw);
  return {
    documents: record(manifest.documents),
    prompts: Object.fromEntries(
      Object.entries(record(manifest.prompts)).flatMap(([task, id]) => (typeof id === "string" ? [[task, id]] : [])),
    ),
    pieces: record(manifest.pieces),
  };
}

const STATUSES: readonly ModuleVersionStatus[] = ["draft", "published", "withdrawn"];

/** The database's answer as the console reads it; what is not shaped as a module or a version is left out. */
export function readModules(raw: unknown): ModuleVersions[] {
  return (Array.isArray(raw) ? raw : []).flatMap((item): ModuleVersions[] => {
    const row = record(item);
    const key = text(row.key);
    if (!key) return [];
    return [
      {
        key,
        name: text(row.name) ?? key,
        state: row.state === "available" ? "available" : "coming_soon",
        tasks: (Array.isArray(row.tasks) ? row.tasks : []).flatMap((value) => {
          const task = record(value);
          const taskKey = text(task.key);
          return taskKey ? [{ key: taskKey, name: text(task.name) ?? taskKey }] : [];
        }),
        now: readManifest(row.now),
        versions: (Array.isArray(row.versions) ? row.versions : []).flatMap((value): ModuleVersionRow[] => {
          const version = record(value);
          const id = text(version.id);
          const status = STATUSES.find((item) => item === version.status);
          if (!id || !status || typeof version.version !== "number") return [];
          return [
            {
              id,
              version: version.version,
              status,
              note: text(version.note) ?? "",
              manifest: readManifest(version.manifest),
              withdrawReason: text(version.withdraw_reason),
              createdAt: text(version.created_at),
              createdByName: text(version.created_by_name),
              publishedAt: text(version.published_at),
              withdrawnAt: text(version.withdrawn_at),
            },
          ];
        }),
        prompts: Object.fromEntries(
          Object.entries(record(row.prompts)).flatMap(([id, value]) => {
            const label = record(value);
            const task = text(label.task);
            return task && typeof label.version === "number"
              ? [[id, { task, version: label.version, module: label.module === true }]]
              : [];
          }),
        ),
      },
    ];
  });
}

/** The latest published version of a module, the one every new case is opened under. */
export const latestPublished = (module: Pick<ModuleVersions, "versions">): ModuleVersionRow | null =>
  module.versions
    .filter((version) => version.status === "published")
    .reduce<ModuleVersionRow | null>(
      (best, version) => (best && best.version > version.version ? best : version),
      null,
    );

/** The draft of a module, if it has one (one at most). */
export const draftOf = (module: Pick<ModuleVersions, "versions">): ModuleVersionRow | null =>
  module.versions.find((version) => version.status === "draft") ?? null;

export type ManifestChange =
  | { area: "documents" | "pieces"; key: string }
  | { area: "prompts"; key: string; from: string | null; to: string | null };

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const keys = (a: object, b: object) => [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();

/**
 * What changes from one manifest to another, area by area: each task whose version of instructions changed (with the
 * one before and the one after), each kind of problem whose documents changed and each piece model that changed.
 * Everything of `to` is new when there is no `from`.
 */
export function manifestChanges(from: ModuleManifest | null, to: ModuleManifest): ManifestChange[] {
  const before: ModuleManifest = from ?? { documents: {}, prompts: {}, pieces: {} };
  const changes: ManifestChange[] = [];
  for (const key of keys(before.prompts, to.prompts)) {
    const was = before.prompts[key] ?? null;
    const is = to.prompts[key] ?? null;
    if (was !== is) changes.push({ area: "prompts", key, from: was, to: is });
  }
  for (const area of ["documents", "pieces"] as const) {
    for (const key of keys(before[area], to[area])) {
      if (!same(before[area][key], to[area][key])) changes.push({ area, key });
    }
  }
  return changes;
}
