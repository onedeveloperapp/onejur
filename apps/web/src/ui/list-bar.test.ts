// The bar of every registration list, drawn on the server as a page draws it: the views scroll instead of breaking,
// the search has no button apart from its field, the filters in force are chips with their way out, "Exportar" shows
// only where the list exports, and the "Novo" is a button for one kind and a menu for several.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ListBar } from "./list-bar.tsx";

const views = [
  { key: "abertos", label: "Abertos", href: "/casos", count: 12, current: true },
  { key: "meus", label: "Meus", href: "/casos?ver=meus", count: 4 },
];

async function find(): Promise<void> {}

describe("the list bar", () => {
  it("draws the views as pills that scroll, the current one marked", () => {
    const html = renderToStaticMarkup(createElement(ListBar, { label: "As visões dos casos", views }));
    expect(html).toContain('aria-label="As visões dos casos"');
    expect(html).toContain("overflow-x-auto");
    expect(html).toContain("w-max");
    expect(html).toMatch(/aria-current="page"[^>]*>Abertos/u);
    expect(html).toContain(">12<");
    expect(html).not.toContain("Exportar");
  });

  it("sends the search in the body, kept with the view, with no button apart", () => {
    const html = renderToStaticMarkup(
      createElement(ListBar, {
        label: "As visões",
        search: { action: find, value: "Maria", keep: { ver: "meus" } },
      }),
    );
    expect(html).toContain('role="search"');
    expect(html).toContain('type="hidden" name="ver" value="meus"');
    expect(html).toContain('name="q"');
    expect(html).toContain('value="Maria"');
    expect(html).toContain('aria-label="Buscar"');
    expect(html).not.toMatch(/>Buscar<\/button>/u);
  });

  it("says the filters in force as chips, each with its way out, and clears them all", () => {
    const html = renderToStaticMarkup(
      createElement(ListBar, {
        label: "As visões",
        filter: createElement("p", null, "Os campos"),
        filters: [
          { key: "area", label: "Área: Cível", clearHref: "/casos?tipo=x" },
          { key: "tipo", label: "Tipo: Indenização", clearHref: "/casos?area=y" },
        ],
        clearHref: "/casos",
      }),
    );
    expect(html).toContain("Filtros em vigor");
    expect(html).toContain('aria-label="Tirar o filtro Área: Cível"');
    expect(html).toContain('href="/casos?tipo=x"');
    expect(html).toContain('aria-label="Filtrar, 2 em vigor"');
    expect(html).toMatch(/href="\/casos"[^>]*>Limpar os filtros/u);
  });

  it("shows Exportar only where the list exports, and the Novo for one kind or several", () => {
    const one = renderToStaticMarkup(
      createElement(ListBar, {
        label: "As visões",
        exports: [{ label: "Planilha", href: "/financeiro/lancamentos.csv" }],
        create: { label: "Novo lançamento", href: "/financeiro/lancamentos/novo" },
      }),
    );
    expect(one).toMatch(/href="\/financeiro\/lancamentos.csv" download=""/u);
    expect(one).toContain("Exportar");
    expect(one).toMatch(/href="\/financeiro\/lancamentos\/novo"[^>]*>.*Novo lançamento/u);

    const several = renderToStaticMarkup(
      createElement(ListBar, {
        label: "As visões",
        create: {
          label: "Novo",
          items: [
            { label: "Receita", href: "/financeiro/lancamentos/novo?tipo=receita" },
            { label: "Despesa", href: "/financeiro/lancamentos/novo?tipo=despesa" },
          ],
        },
      }),
    );
    expect(several).toContain('aria-expanded="false"');
    expect(several).toContain("Receita");
    expect(several).toContain("Despesa");
  });
});
