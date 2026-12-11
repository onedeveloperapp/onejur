// The kit's pieces that decide what to draw: drawn on the server, as the pages draw them.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DayBars, type DayBar } from "./day-bars.tsx";
import { SelectField } from "./select-field.tsx";

const words = { show: "Ver como tabela", day: "Dia", value: "Custo" };
const bar = (key: string, value: number): DayBar => ({ key, short: key, value, day: key, said: String(value) });

describe("the kit", () => {
  it("draws no plot when every day is at zero, and the days when one is not", () => {
    const empty = renderToStaticMarkup(
      createElement(DayBars, { bars: [bar("01/12", 0), bar("02/12", 0)], label: "Custo", words }),
    );
    expect(empty).toBe("");
    const drawn = renderToStaticMarkup(
      createElement(DayBars, { bars: [bar("01/12", 0), bar("02/12", 3)], label: "Custo", words }),
    );
    expect(drawn).toContain("Ver como tabela");
    expect(drawn).toContain("height:100%");
  });

  it("says under a choice what was read from a document, tied to it for a screen reader", () => {
    const html = renderToStaticMarkup(
      createElement(SelectField, {
        name: "uf",
        label: "Estado",
        options: [{ value: "GO", label: "GO" }],
        hint: "Lido do comprovante",
        value: "GO",
        onChange: () => {},
      }),
    );
    expect(html).toContain('aria-describedby="campo-uf-dica"');
    expect(html).toContain('id="campo-uf-dica"');
    expect(html).toContain("Lido do comprovante");
  });
});
