// The resolver of the catalogs (docs/PLANO.md 4.6): it knows every domain that has a catalog, fills a key with the
// row's values, and answers null, never a "{name}", for a key or a value it does not have.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CATALOG_DOMAINS, message } from "./messages.ts";

const domains = path.resolve(__dirname, "..", "domains");

describe("the words of a message_key", () => {
  it("knows the catalog of every domain that has one", () => {
    const withCatalog = fs
      .readdirSync(domains)
      .filter((d) => fs.existsSync(path.join(domains, d, "messages.pt-BR.json")))
      .sort();
    expect([...CATALOG_DOMAINS].sort()).toEqual(withCatalog);
  });

  it("fills a key of a domain with the row's values, the brand in place", () => {
    expect(message("plataforma.email.alert.preview", { where: "o início", since: "10:40" })).toBe(
      "o início, na janela das 10:40",
    );
    expect(message("plataforma.waiting.notice_unknown")).toBe("Um aviso do OneJur.");
  });

  it("answers null for a key no catalog has, a value the row lacks, or a value that is not a word or a number", () => {
    expect(message("plataforma.nao.existe")).toBeNull();
    expect(message("ninguem.waiting.unknown")).toBeNull();
    expect(message("semponto")).toBeNull();
    expect(message("plataforma.email.alert.preview", { where: "o início" })).toBeNull();
    expect(message("plataforma.email.alert.preview", { where: { x: 1 }, since: "10:40" })).toBeNull();
  });
});
