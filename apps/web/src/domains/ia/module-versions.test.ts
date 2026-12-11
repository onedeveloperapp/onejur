import { describe, expect, it } from "vitest";
import { draftOf, latestPublished, manifestChanges, readManifest, readModules } from "./module-versions.ts";

const manifest = (prompts: Record<string, string>, documents: Record<string, unknown> = {}) => ({
  documents,
  prompts,
  pieces: {},
});

describe("the versions of a module", () => {
  it("reads the database's answer, leaving out what is not shaped as a module or a version", () => {
    const [module, ...rest] = readModules([
      {
        key: "passageiro",
        name: "Direito do Passageiro",
        state: "coming_soon",
        tasks: [{ key: "atendimento.duvida", name: "A resposta a uma dúvida do cliente" }, { name: "sem chave" }],
        now: manifest({ "atendimento.duvida": "p2" }),
        versions: [
          { id: "v1", version: 1, status: "published", note: "Primeira", manifest: manifest({}), published_at: "x" },
          { id: "v2", version: 2, status: "nenhum", note: "Errada", manifest: manifest({}) },
        ],
        prompts: { p2: { task: "atendimento.duvida", version: 2, module: true }, p3: { version: 3 } },
      },
      { name: "sem chave" },
    ]);
    expect(rest).toEqual([]);
    expect(module?.tasks).toEqual([{ key: "atendimento.duvida", name: "A resposta a uma dúvida do cliente" }]);
    expect(module?.versions.map((v) => v.id)).toEqual(["v1"]);
    expect(module?.prompts).toEqual({ p2: { task: "atendimento.duvida", version: 2, module: true } });
    expect(readModules(null)).toEqual([]);
  });

  it("names the latest published version and the draft", () => {
    const versions = readModules([
      {
        key: "m",
        versions: [
          { id: "a", version: 3, status: "draft", manifest: manifest({}) },
          { id: "b", version: 2, status: "withdrawn", manifest: manifest({}) },
          { id: "c", version: 1, status: "published", manifest: manifest({}) },
        ],
      },
    ])[0]!;
    expect(latestPublished(versions)?.id).toBe("c");
    expect(draftOf(versions)?.id).toBe("a");
    expect(latestPublished({ versions: [] })).toBeNull();
  });

  it("says what changed from one manifest to another, and everything is new with nothing before", () => {
    const before = readManifest(manifest({ a: "1", b: "2" }, { voo: ["bilhete"] }));
    const after = readManifest(manifest({ a: "1", b: "3", c: "4" }, { voo: ["bilhete", "identidade"] }));
    expect(manifestChanges(before, after)).toEqual([
      { area: "prompts", key: "b", from: "2", to: "3" },
      { area: "prompts", key: "c", from: null, to: "4" },
      { area: "documents", key: "voo" },
    ]);
    expect(manifestChanges(after, after)).toEqual([]);
    expect(manifestChanges(null, readManifest(manifest({ a: "1" })))).toEqual([
      { area: "prompts", key: "a", from: null, to: "1" },
    ]);
  });
});
