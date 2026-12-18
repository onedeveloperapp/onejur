// The kit's pieces that decide what to draw: drawn on the server, as the pages draw them.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Board, type BoardCard, type BoardWords } from "./board.tsx";
import { DayBars, type DayBar } from "./day-bars.tsx";
import { ProgressBar, ProgressSteps, type ProgressStep } from "./progress-steps.tsx";
import { Ring } from "./ring.tsx";
import { SelectField } from "./select-field.tsx";

const words = { show: "Ver como tabela", day: "Dia", value: "Custo" };
const bar = (key: string, value: number): DayBar => ({ key, short: key, value, day: key, said: String(value) });

describe("the kit", () => {
  it("draws a share in a ring from the top, a small part a sliver, nothing of a whole of nothing", () => {
    const ring = (part: number, whole: number) =>
      renderToStaticMarkup(createElement(Ring, { part, whole, tone: "info", label: "parte do total" }));
    expect(ring(3, 0)).toBe("");
    const none = ring(0, 7);
    expect(none).toContain("0%");
    expect(none.match(/<circle/gu)).toHaveLength(1);
    const small = ring(1, 200);
    expect(small).toContain("1%");
    expect(small).toContain('stroke-dasharray="3 97"');
    const part = ring(2, 7);
    expect(part).toContain('role="img"');
    expect(part).toContain('aria-label="parte do total"');
    expect(part).toContain("29%");
    expect(part).toContain('stroke-dasharray="29 71"');
    expect(part).toContain("stroke:hsl(var(--info))");
  });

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

  it("draws a way's steps with the one under way marked, each that leads somewhere a link, and the way in small", () => {
    const steps: ProgressStep[] = [
      { key: "a", label: "Entrada", state: "done", icon: null, href: "#link" },
      { key: "b", label: "Documentos", state: "current", icon: null, href: "#documentos" },
      { key: "c", label: "Encerrado", state: "next", icon: null },
    ];
    const html = renderToStaticMarkup(
      createElement(ProgressSteps, {
        steps,
        words: {
          label: "O caminho do caso",
          states: { done: "concluída", current: "em andamento", next: "a seguir", stopped: "parou aqui" },
          compact: "Etapa 2 de 3: Documentos",
          show: "Ver as etapas",
        },
      }),
    );
    // Across and down: the step under way is said as the current step in both, and said in words beside its name.
    expect(html.match(/aria-current="step"/gu)).toHaveLength(2);
    expect(html).toContain("em andamento");
    expect(html).toContain('href="#documentos"');
    expect(html).not.toContain('href="#undefined"');
    expect(html).toContain("Etapa 2 de 3: Documentos");
    expect(html).toContain("Ver as etapas");
    // The line across is filled to the step under way: half of a way of three.
    expect(html).toContain("width:50%");

    const bar = renderToStaticMarkup(
      createElement(ProgressBar, { steps: 3, reached: 1, state: "progress", label: "x" }),
    );
    expect(bar.match(/bg-primary/gu)).toHaveLength(1);
    expect(bar.match(/bg-warning/gu)).toHaveLength(1);
    expect(bar.match(/bg-grey-100/gu)).toHaveLength(1);
  });
});
