// The firms' sites on the server that serves them (parity MK-060; site.sync_disk): the worker writes the files of each
// published version to the folder the edge serves and points each name the site answers by at it; the edge serves
// hosts/<name>/ as it is, with the certificate it asks for each name (/api/public/site/ask). Under the root:
//
//   builds/<firm>/<version>/   the files of a version, opened whole from its ZIP before anything points to it (.complete)
//   hosts/<name>               a link to the version a name serves, swapped in one rename
//
// A site taken down loses its names at once; a name no site has any more is removed; a firm keeps its last two versions
// on disk. It writes only where SITES_ROOT names the folder: anywhere else the job ends and writes nothing.
import { mkdir, readdir, readlink, rename, rm, stat, symlink, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { unzipFiles } from "@onejur/documents/zip";
import type { ObjectReader } from "@onejur/storage";

export interface SyncRow {
  org_id: string;
  version: number;
  file_id: string;
  path: string;
  hosts: string[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const HOST = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?){2,}$/u;
const FILE = /^[a-z0-9][a-z0-9._/-]*$/u;

/** Where a file of a build goes, or null when its path would leave the build's folder. */
export function filePlace(buildDir: string, file: string): string | null {
  if (!FILE.test(file) || file.includes("..") || file.length > 200) return null;
  const place = path.resolve(buildDir, file);
  return place.startsWith(path.resolve(buildDir) + path.sep) ? place : null;
}

const exists = (place: string) =>
  stat(place).then(
    () => true,
    () => false,
  );

/** Opens a version's ZIP under its folder, then marks it whole; a version already whole is left as it is. */
async function writeBuild(store: ObjectReader, row: SyncRow, dir: string, signal: AbortSignal): Promise<boolean> {
  if (await exists(path.join(dir, ".complete"))) return false;
  const read = await store.read(row.path, signal);
  if (!read.ok) throw new Error(`site_zip_${read.code}`);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  for (const file of unzipFiles(read.bytes)) {
    const place = filePlace(dir, file.name);
    if (!place) continue;
    await mkdir(path.dirname(place), { recursive: true });
    await writeFile(place, file.bytes);
  }
  await writeFile(path.join(dir, ".complete"), new Date().toISOString());
  return true;
}

/** Points a name at a build in one rename, so the edge never sees it half changed. */
async function pointHost(hostsDir: string, host: string, target: string): Promise<boolean> {
  const link = path.join(hostsDir, host);
  const current = await readlink(link).catch(() => null);
  if (current === target) return false;
  const temporary = `${link}.${process.pid}.tmp`;
  await unlink(temporary).catch(() => undefined);
  await symlink(target, temporary, "dir");
  try {
    await rename(temporary, link);
  } catch (error) {
    // Windows never renames a link over another (a development machine): the old one goes first there.
    if (process.platform !== "win32") throw error;
    await unlink(link).catch(() => undefined);
    await rename(temporary, link);
  }
  return true;
}

/** Keeps a firm's current version and the one before it; the older ones go. */
async function pruneBuilds(firmDir: string, version: number): Promise<void> {
  const versions = await readdir(firmDir).catch(() => [] as string[]);
  for (const name of versions) {
    const number = Number(name);
    if (Number.isInteger(number) && number < version - 1) {
      await rm(path.join(firmDir, name), { recursive: true, force: true });
    }
  }
}

export interface SyncCounts {
  written: number;
  pointed: number;
  removed: number;
  failed: number;
  /** Each site's version now on disk, for worker.site_synced. */
  served: { org_id: string; version: number }[];
}

/** Every published site on the disk as the database lists it; a firm whose files failed is tried at the next run. */
export async function syncSitesToDisk(
  rows: readonly SyncRow[],
  root: string,
  store: ObjectReader,
  signal: AbortSignal,
): Promise<SyncCounts> {
  const counts: SyncCounts = { written: 0, pointed: 0, removed: 0, failed: 0, served: [] };
  const buildsDir = path.join(root, "builds");
  const hostsDir = path.join(root, "hosts");
  await mkdir(hostsDir, { recursive: true });
  const named = new Set<string>();
  for (const row of rows) {
    if (!UUID.test(row.org_id) || !Number.isInteger(row.version) || row.version < 1) continue;
    const hosts = row.hosts.map((host) => host.toLowerCase()).filter((host) => HOST.test(host));
    for (const host of hosts) named.add(host);
    if (signal.aborted) continue;
    try {
      const firmDir = path.join(buildsDir, row.org_id);
      const dir = path.join(firmDir, String(row.version));
      if (await writeBuild(store, row, dir, signal)) counts.written += 1;
      for (const host of hosts) if (await pointHost(hostsDir, host, dir)) counts.pointed += 1;
      counts.served.push({ org_id: row.org_id, version: row.version });
      await pruneBuilds(firmDir, row.version);
    } catch {
      counts.failed += 1;
    }
  }
  // A name no live site has any more (a site taken down, a domain removed) stops being served.
  for (const name of await readdir(hostsDir).catch(() => [] as string[])) {
    if (named.has(name)) continue;
    await unlink(path.join(hostsDir, name)).catch(() => undefined);
    counts.removed += 1;
  }
  return counts;
}
