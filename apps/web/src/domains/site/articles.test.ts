// The pure rules of the help and the blog (parity SP-007, SP-028): the address made from a title, the search over the
// list already brought, the categories with their articles, and the tags typed in one line.
import { describe, expect, it } from "vitest";
import { articleSlug, helpGroups, isArticleSlug, searchHelp, tagsOf, type PublicArticleItem } from "./articles.ts";

const item = (slug: string, title: string, description: string, group: string, name: string): PublicArticleItem => ({
  slug,
  title,
  description,
  group,
  group_name: name,
  author: null,
  tags: [],
  published_at: "2099-03-02T12:00:00Z",
  updated_at: "2099-03-02T12:00:00Z",
});

describe("the address of an article", () => {
  it("is the title in lower case, with no accents, its words joined by hyphens", () => {
    expect(articleSlug("Como entrar no OneJur?")).toBe("como-entrar-no-onejur");
    expect(articleSlug("  Procuração & contrato: o que o cliente assina ")).toBe(
      "procuracao-contrato-o-que-o-cliente-assina",
    );
    expect(isArticleSlug(articleSlug("Prazos, publicações e audiências"))).toBe(true);
  });

  it("is cut at a whole word within the limit", () => {
    expect(articleSlug("segundo fator obrigatorio", 14)).toBe("segundo-fator");
    expect(articleSlug("abcdefghijklmnop", 5)).toBe("abcde");
    expect(articleSlug("!!!")).toBe("");
  });

  it("refuses what the table would refuse", () => {
    expect(isArticleSlug("Como-Entrar")).toBe(false);
    expect(isArticleSlug("como--entrar")).toBe(false);
    expect(isArticleSlug("-como")).toBe(false);
  });
});

describe("the help's search", () => {
  const articles = [
    item("como-entrar", "Como entrar", "Do convite ao primeiro acesso.", "acesso", "Acesso"),
    item("segundo-fator", "O segundo fator", "O código do aplicativo a cada entrada.", "acesso", "Acesso"),
    item("procuracao", "A procuração do escritório", "O modelo que o cliente assina.", "papeis", "Papéis"),
  ];

  it("finds every word typed, with no accents and no case, the title's matches first", () => {
    expect(searchHelp(articles, "PROCURACAO").map((a) => a.slug)).toEqual(["procuracao"]);
    expect(searchHelp(articles, "papeis").map((a) => a.slug)).toEqual(["procuracao"]);
    expect(searchHelp(articles, "acesso").map((a) => a.slug)).toEqual(["como-entrar", "segundo-fator"]);
    expect(searchHelp(articles, "segundo codigo").map((a) => a.slug)).toEqual(["segundo-fator"]);
  });

  it("finds nothing for an empty search, and at most the limit", () => {
    expect(searchHelp(articles, "   ")).toEqual([]);
    expect(searchHelp(articles, "o", 2)).toHaveLength(2);
  });
});

describe("the help's categories", () => {
  it("keep the database's order and leave out a category with no article", () => {
    const groups = helpGroups(
      [
        { slug: "papeis", name: "Papéis" },
        { slug: "vazia", name: "Vazia" },
        { slug: "acesso", name: "Acesso" },
      ],
      [item("a", "A", "a", "acesso", "Acesso"), item("b", "B", "b", "papeis", "Papéis")],
    );
    expect(groups.map((group) => [group.slug, group.articles.map((a) => a.slug)])).toEqual([
      ["papeis", ["b"]],
      ["acesso", ["a"]],
    ]);
  });
});

describe("the tags typed in one line", () => {
  it("are each once, trimmed, the blank ones dropped", () => {
    expect(tagsOf(" novidades, prazos,, novidades ,")).toEqual(["novidades", "prazos"]);
  });
});
