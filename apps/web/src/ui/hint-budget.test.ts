// The "i" holds at most 200 characters (app-ux, "Less text on the screens"): every text of every catalog that goes
// behind one, a key ending in "hint", is measured here with the product's name in place, so a longer one fails this
// test instead of a page. The page draws a longer one cut, and says so in the log.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { withBrand } from "@onejur/content";
import { describe, expect, it } from "vitest";
import { HINT_LIMIT, hintText } from "./page-header.tsx";

const SRC = fileURLToPath(new URL("..", import.meta.url));

function catalogs(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) catalogs(path, found);
    else if (entry.name === "messages.pt-BR.json") found.push(path);
  }
  return found;
}

describe("the hints behind the i", () => {
  it("are 200 characters at most in every catalog", () => {
    const files = catalogs(SRC);
    expect(files.length).toBeGreaterThan(1);
    const long: string[] = [];
    for (const file of files) {
      const messages = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
      for (const [key, value] of Object.entries(messages)) {
        if (!/(?:^|[._])hint$/u.test(key) || typeof value !== "string") continue;
        const length = withBrand(value).length;
        if (length > HINT_LIMIT) long.push(`${file.slice(SRC.length)} ${key}: ${length}`);
      }
    }
    expect(long).toEqual([]);
  });

  it("cuts a longer one where it is drawn, never failing the page", () => {
    expect(hintText("Curta.")).toBe("Curta.");
    const cut = hintText("a".repeat(HINT_LIMIT + 40));
    expect(cut.length).toBeLessThanOrEqual(HINT_LIMIT);
    expect(cut.endsWith("…")).toBe(true);
  });
});
