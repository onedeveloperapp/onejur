import { describe, expect, it } from "vitest";
import { artFileName, artFileNames, artOf, paintedOf, slideWords, themeChoices } from "./art.ts";

describe("the names of an art's files (MK-054)", () => {
  it("are the title in plain letters, cut after its last whole word within 40 characters", () => {
    expect(artFileName("Divórcio consensual: é possível?")).toBe("divorcio-consensual-e-possivel");
    // 48 characters as a name: cut after "deve", never inside "oferecer".
    expect(artFileName("Quais documentos a companhia aérea deve oferecer")).toBe(
      "quais-documentos-a-companhia-aerea-deve",
    );
    expect(artFileName("Inconstitucionalissimamentequalificadamentejá")).toBe(
      "inconstitucionalissimamentequalificadame",
    );
    expect(artFileName("!!!")).toBe("peca");
  });

  it("number a carousel's slides, and give a post's image the name alone", () => {
    const carousel = artFileNames("Pensão em atraso", 3);
    expect([carousel.slide(0), carousel.slide(2), carousel.pdf, carousel.zip]).toEqual([
      "pensao-em-atraso-01.jpg",
      "pensao-em-atraso-03.jpg",
      "pensao-em-atraso.pdf",
      "pensao-em-atraso.zip",
    ]);
    expect(artFileNames("Pensão em atraso", 1).slide(0)).toBe("pensao-em-atraso.jpg");
  });

  it("fit what worker.art_file_reserve takes", () => {
    const names = artFileNames("Um título qualquer com muitas palavras para cortar no fim", 10);
    for (const name of [names.slide(9), names.pdf, names.zip])
      expect(name).toMatch(/^[a-z0-9-]{1,48}[.](jpg|pdf|zip)$/u);
  });
});

describe("what the page that draws gives back", () => {
  const slide = { index: 0, problems: [], jpeg: "AAAA", width: 1080, height: 1350 };

  it("is kept only in its shape", () => {
    expect(paintedOf([slide], 1)).toEqual([slide]);
    expect(paintedOf([{ ...slide, jpeg: null, problems: ["titulo_linhas"] }], 1)?.[0]?.problems).toEqual([
      "titulo_linhas",
    ]);
  });

  it("refuses an answer of another length, order, problem or kind", () => {
    expect(paintedOf([slide], 2)).toBeNull();
    expect(paintedOf([{ ...slide, index: 1 }], 1)).toBeNull();
    expect(paintedOf([{ ...slide, problems: ["grande"] }], 1)).toBeNull();
    expect(paintedOf([{ ...slide, jpeg: 7 }], 1)).toBeNull();
    expect(paintedOf([{ ...slide, width: 1.5 }], 1)).toBeNull();
    expect(paintedOf("x", 1)).toBeNull();
  });
});

describe("a slide in words, for who cannot see it", () => {
  it("joins what the slide says, its lines on one line", () => {
    expect(
      slideWords({
        role: "ponto",
        label: "CARTÓRIO",
        title: "Com acordo",
        lines: ["Sem filhos\nmenores."],
        cards: [{ title: "1", text: "Os dois concordam" }],
        figure: { value: "30", caption: "dias", source: null },
      }),
    ).toBe("CARTÓRIO. Com acordo. Sem filhos menores.. 1. Os dois concordam. 30. dias");
    expect(slideWords(undefined)).toBe("");
  });
});

describe("an art read back from the board", () => {
  const raw = {
    version: 2,
    state: "pronta",
    format: "carrossel",
    ratio: "4:5",
    slides: [{ role: "gancho", title: "Sem briga" }],
    color: "#1a2b3c",
    theme_choice: "roxo",
    theme: "escuro",
    firm_name: "Escritório Exemplo",
    logo_file_id: null,
    files: null,
    pdf_file_id: null,
    zip_file_id: null,
    over: null,
    problem: null,
    asked_at: "2099-03-01T09:00:00Z",
    drawn_at: "2099-03-01T09:01:00Z",
  };

  it("keeps a theme it knows and lists that are lists", () => {
    const art = artOf(raw);
    expect(art).toMatchObject({ version: 2, theme_choice: null, theme: "escuro", files: [], over: [] });
  });

  it("is none for a state, a measure or slides it does not know", () => {
    expect(artOf(null)).toBeNull();
    expect(artOf({ ...raw, state: "substituida" })).toBeNull();
    expect(artOf({ ...raw, ratio: "2:3" })).toBeNull();
    expect(artOf({ ...raw, slides: null })).toBeNull();
  });
});

describe("the themes a firm may choose (MK-052)", () => {
  it("offers Claro and Escuro always, and the brand's colour only where words read on it", () => {
    expect(themeChoices({ color: "#1a2b3c", theme: "marca" })).toEqual({
      offered: ["claro", "escuro", "marca"],
      chosen: "marca",
    });
    const grey = themeChoices({ color: "#787878", theme: "marca" });
    expect(grey.offered).not.toContain("marca");
    expect(grey.chosen).toBeNull();
  });
});
