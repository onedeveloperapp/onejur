import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LOGGED } from "./logged.ts";

const app = path.resolve(__dirname, "..", "app", "(app)");

/** The addresses of a route group's first folders: a group's own folders are walked, @slots and _private ones are not. */
function addresses(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isDirectory() || entry.name.startsWith("@") || entry.name.startsWith("_")) return [];
    if (entry.name.startsWith("(")) return addresses(path.join(dir, entry.name));
    return [`/${entry.name}`];
  });
}

describe("the pages that need a session", () => {
  it("are every page of the logged area and the console, so sign-in keeps where the person was going", () => {
    const pages = addresses(app).filter((address) => address !== "/kit");
    expect(pages.length).toBeGreaterThan(10);
    expect(pages.filter((address) => !LOGGED.test(address))).toEqual([]);
    expect(pages.filter((address) => !LOGGED.test(`${address}/algo`))).toEqual([]);
  });

  it("never take the site, a page by link or the kit", () => {
    for (const address of [
      "/",
      "/contato",
      "/ajuda",
      "/c/um-token",
      "/convite/um-token",
      "/entrar",
      "/kit",
      "/inicios",
    ]) {
      expect(LOGGED.test(address), address).toBe(false);
    }
  });
});
