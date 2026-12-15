// The kit's pieces that decide what to draw: drawn on the server, as the pages draw them.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Board, type BoardCard, type BoardWords } from "./board.tsx";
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

  it("draws a board whose cards a person moves, OneJur's own never, and a board OneJur alone moves", () => {
    const boardWords: BoardWords = {
      moveTo: "Mover para {column}",
      moved: "{card} foi para {column}.",
      refused: "Não deu para mover {card}.",
      empty: "Nada aqui",
      menu: "O que fazer com {card}",
    };
    const columns = [
      { key: "a", title: "A fazer" },
      { key: "b", title: "Feito", count: 12 },
      { key: "c", title: "Revisão" },
    ];
    const cards: BoardCard[] = [
      { id: "1", column: "a", label: "Ligar para o cliente" },
      { id: "2", column: "a", label: "Escrever a peça", locked: true },
      { id: "3", column: "b", label: "Conferir a partilha" },
    ];
    const draw = (move?: (id: string, column: string) => Promise<boolean>) =>
      renderToStaticMarkup(
        createElement(Board<BoardCard>, {
          label: "Quadro de tarefas",
          columns,
          cards,
          renderCard: (card: BoardCard) => createElement("p", null, card.label),
          move,
          words: boardWords,
        }),
      );
    const moving = draw(async () => true);
    expect(moving).toContain('aria-label="Quadro de tarefas"');
    expect(moving).toContain("Nada aqui");
    expect(moving).toContain(">12<");
    expect(moving).toContain('aria-label="O que fazer com Ligar para o cliente"');
    expect(moving).not.toContain('aria-label="O que fazer com Escrever a peça"');
    expect(moving.match(/cursor-grab touch-none/gu)?.length).toBe(2);
    const watching = draw();
    expect(watching).not.toContain("cursor-grab");
    expect(watching).not.toContain("O que fazer com");
  });
});
