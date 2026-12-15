// The help's and the blog's reads when the database does not answer (parity SP-A04; docs/PLANO.md F8, "a regeneração
// que falha mantém a última versão boa"): while a page regenerates, the read throws, so Next keeps the last good page;
// at a build with no database the lists answer null, which the pages say as unreadable, never as an empty list.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ unstable_cache: <T>(work: T) => work, revalidateTag: () => undefined }));
vi.mock("../../infra/db.ts", () => ({
  asServer: async () => {
    throw new Error("database_down");
  },
  operatorRead: async () => {
    throw new Error("database_down");
  },
}));

const { readArticle, readBlog, readHelpCenter, readPublishedArticles } = await import("./queries.ts");
const phase = process.env.NEXT_PHASE;

afterEach(() => {
  if (phase === undefined) delete process.env.NEXT_PHASE;
  else process.env.NEXT_PHASE = phase;
});

describe("the help's and the blog's reads with no database", () => {
  it("throw while a page regenerates, so the last good page stays", async () => {
    delete process.env.NEXT_PHASE;
    await expect(readHelpCenter()).rejects.toThrow("database_down");
    await expect(readBlog()).rejects.toThrow("database_down");
    await expect(readArticle("help", "como-entrar")).rejects.toThrow("database_down");
    await expect(readPublishedArticles()).rejects.toThrow("database_down");
  });

  it("answer unreadable at a build, never an empty list; the map lists none", async () => {
    process.env.NEXT_PHASE = "phase-production-build";
    expect(await readHelpCenter()).toBeNull();
    expect(await readBlog()).toBeNull();
    expect(await readPublishedArticles()).toEqual([]);
  });

  it("never look for an address the table could not hold", async () => {
    delete process.env.NEXT_PHASE;
    expect(await readArticle("blog", "../segredo")).toBeNull();
    expect(await readArticle("help", "Como-Entrar")).toBeNull();
  });
});
