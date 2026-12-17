import { mkdtemp, readFile, readlink, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { zipFiles } from "@onejur/documents/zip";
import type { ObjectReader } from "@onejur/storage";
import { filePlace, type SyncRow, syncSitesToDisk } from "./site-disk.ts";

const ORG = "b1000000-0000-4000-8000-00000000000a";
const signal = new AbortController().signal;

/** The firm's bucket in memory: the ZIP of each version at its path. */
function bucket(objects: Record<string, Uint8Array>): ObjectReader & { reads: string[] } {
  const reads: string[] = [];
  return {
    bucket: "firm-files",
    reads,
    info: async () => ({ ok: false, code: "missing" }) as never,
    read: async (place: string) => {
      reads.push(place);
      const bytes = objects[place];
      return bytes ? { ok: true, bytes } : ({ ok: false, code: "missing" } as never);
    },
    write: async () => ({ ok: true }),
    remove: async () => ({ ok: true, removed: [] }),
  } as ObjectReader & { reads: string[] };
}

const site = zipFiles(
  [
    { name: "index.html", bytes: Buffer.from("<h1>Prado</h1>") },
    { name: "marca/logo.png", bytes: new Uint8Array([137, 80, 78, 71]) },
    { name: "../fora.html", bytes: Buffer.from("x") },
  ],
  { level: 6 },
);

const row = (over: Partial<SyncRow> = {}): SyncRow => ({
  org_id: ORG,
  version: 2,
  file_id: "f0000000-0000-4000-8000-000000000001",
  path: "org/x/site_build/1",
  hosts: ["prado.sites.onejur.test", "www.prado.test"],
  ...over,
});

let root: string | null = null;
afterEach(async () => {
  if (root) await rm(root, { recursive: true, force: true });
  root = null;
});

describe("a site on the edge's folder", () => {
  it("never writes a file outside its build's folder", () => {
    expect(filePlace("/srv/b/1", "index.html")).toBe(path.resolve("/srv/b/1", "index.html"));
    expect(filePlace("/srv/b/1", "areas/x/index.html")).toBe(path.resolve("/srv/b/1", "areas/x/index.html"));
    expect(filePlace("/srv/b/1", "../2/index.html")).toBeNull();
    expect(filePlace("/srv/b/1", "/etc/passwd")).toBeNull();
    expect(filePlace("/srv/b/1", ".complete")).toBeNull();
  });

  it("opens a version whole from its ZIP, points each name at it, and says what it serves", async () => {
    root = await mkdtemp(path.join(tmpdir(), "onejur-sites-"));
    const store = bucket({ "org/x/site_build/1": site });
    const counts = await syncSitesToDisk([row()], root, store, signal);
    expect(counts).toMatchObject({ written: 1, pointed: 2, removed: 0, failed: 0 });
    expect(counts.served).toEqual([{ org_id: ORG, version: 2 }]);
    const dir = path.join(root, "builds", ORG, "2");
    expect(await readFile(path.join(root, "hosts", "www.prado.test", "index.html"), "utf8")).toBe("<h1>Prado</h1>");
    expect([...(await readFile(path.join(dir, "marca", "logo.png")))]).toEqual([137, 80, 78, 71]);
    expect(await readlink(path.join(root, "hosts", "prado.sites.onejur.test"))).toBe(dir);
    await expect(stat(path.join(root, "builds", ORG, "fora.html"))).rejects.toThrow();

    // Run again: the version already whole is not read again, nor a name pointed again.
    const again = await syncSitesToDisk([row()], root, store, signal);
    expect(again).toMatchObject({ written: 0, pointed: 0, failed: 0 });
    expect(store.reads).toHaveLength(1);
  });

  it("stops serving the names of a site taken down, and keeps a firm's last two versions", async () => {
    root = await mkdtemp(path.join(tmpdir(), "onejur-sites-"));
    const store = bucket({ a: site, b: site, c: site });
    await syncSitesToDisk([row({ version: 1, path: "a" })], root, store, signal);
    await syncSitesToDisk([row({ version: 2, path: "b" })], root, store, signal);
    await syncSitesToDisk([row({ version: 3, path: "c" })], root, store, signal);
    await expect(stat(path.join(root, "builds", ORG, "1"))).rejects.toThrow();
    expect((await stat(path.join(root, "builds", ORG, "2"))).isDirectory()).toBe(true);
    const counts = await syncSitesToDisk([], root, store, signal);
    expect(counts.removed).toBe(2);
    await expect(readlink(path.join(root, "hosts", "prado.sites.onejur.test"))).rejects.toThrow();
  });

  it("counts a version whose ZIP could not be read, and serves nothing of it", async () => {
    root = await mkdtemp(path.join(tmpdir(), "onejur-sites-"));
    const counts = await syncSitesToDisk([row()], root, bucket({}), signal);
    expect(counts).toMatchObject({ written: 0, failed: 1, served: [] });
  });
});
