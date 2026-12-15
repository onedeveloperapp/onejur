import { describe, expect, it } from "vitest";
import { WATCH_SILENT_MINUTES, watchConditions, watchKey } from "./watch.ts";

const now = new Date("2099-03-02T15:20:00Z");
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

describe("the Vercel's watch", () => {
  it("tells a database that did not answer, and nothing else", () => {
    expect(watchConditions({ database: "down", workerAt: null }, now)).toEqual(["db_down"]);
  });

  it("tells a worker that never beat, or beat longer ago than the line", () => {
    expect(watchConditions({ database: "ok", workerAt: null }, now)).toEqual(["worker_silent"]);
    expect(watchConditions({ database: "ok", workerAt: ago(WATCH_SILENT_MINUTES + 1) }, now)).toEqual([
      "worker_silent",
    ]);
  });

  it("is quiet while the worker beats within the line", () => {
    expect(watchConditions({ database: "ok", workerAt: ago(2) }, now)).toEqual([]);
    expect(watchConditions({ database: "ok", workerAt: ago(WATCH_SILENT_MINUTES) }, now)).toEqual([]);
  });

  it("keys each e-mail by the condition and the hour, so a second ask of the hour sends nothing", () => {
    expect(watchKey("worker_silent", now)).toBe("watch-worker_silent-2099-03-02T15");
    expect(watchKey("worker_silent", new Date("2099-03-02T15:59:00Z"))).toBe(watchKey("worker_silent", now));
    expect(watchKey("worker_silent", new Date("2099-03-02T16:00:00Z"))).not.toBe(watchKey("worker_silent", now));
    expect(watchKey("db_down", now)).not.toBe(watchKey("worker_silent", now));
  });
});
