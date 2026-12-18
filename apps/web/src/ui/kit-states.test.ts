// The kit's parts that say where a thing stands, drawn on the server as the pages draw them: a number not counted yet,
// a state line and a card's state, a board with nothing in it and the refusal said in sight, the fields a screen
// holds the value of, a step whose primary waits and the menu of the frame closed.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Board, type BoardCard, type BoardWords } from "./board.tsx";
import { CardTitle, SectionTitle } from "./card.tsx";
import { DocumentField } from "./document-field.tsx";
import { MenuButton } from "./menu-button.tsx";
import { NumberCard } from "./number-card.tsx";
import { PhoneField } from "./phone-field.tsx";
import { SetupWizard } from "./setup-wizard.tsx";
import { StateLine } from "./state-line.tsx";

const boardWords: BoardWords = {
  moveTo: "Mover para {column}",
  moved: "{card} foi para {column}.",
  refused: "Não deu para mover {card}. O cartão voltou.",
  empty: "Nada aqui",
  menu: "O que fazer com {card}",
  moreLeft: "Ver as colunas à esquerda",
  moreRight: "Ver as colunas à direita",
};

const wizardWords = {
  stepOf: "Passo {current} de {total}",
  stepNext: "Passo {current} de {total} · a seguir, {next}",
  steps: "Os passos",
  stepDone: "feito",
  back: "Voltar",
  continue: "Continuar",
  finish: "Concluir",
  working: "Conferindo",
};

describe("the kit says where things stand", () => {
  it("draws a number not counted yet as its reason, never as a value", () => {
    const html = renderToStaticMarkup(
      createElement(NumberCard, { title: "Êxito", pending: "Com 5 processos julgados, hoje são 2" }),
    );
    expect(html).toContain("Com 5 processos julgados, hoje são 2");
    expect(html).not.toContain("text-4xl");
    const counted = renderToStaticMarkup(createElement(NumberCard, { title: "Casos", value: 12 }));
    expect(counted).toContain("text-4xl");
  });

  it("leads a number with its icon and draws its share beside it, never beside a number not counted yet", () => {
    const icon = createElement("svg", { "data-icon": "reunioes" });
    const ring = createElement("span", { "data-ring": "1" });
    const drawn = renderToStaticMarkup(
      createElement(NumberCard, {
        title: "Reuniões do mês",
        icon,
        value: 3,
        visual: ring,
        line: "1 feita · 2 marcadas",
      }),
    );
    expect(drawn.indexOf('data-icon="reunioes"')).toBeLessThan(drawn.indexOf("Reuniões do mês"));
    expect(drawn.indexOf(">3<")).toBeLessThan(drawn.indexOf('data-ring="1"'));
    expect(drawn).toContain("justify-between");
    const pending = renderToStaticMarkup(
      createElement(NumberCard, { title: "Êxito", pending: "Ainda sem número", visual: ring }),
    );
    expect(pending).not.toContain("data-ring");
  });

  it("shares its rows with the cards beside it only when asked, a number not counted yet taking a row more", () => {
    const alone = renderToStaticMarkup(createElement(NumberCard, { title: "Leads do mês", value: 3 }));
    expect(alone).not.toContain("subgrid");
    const shared = renderToStaticMarkup(
      createElement(NumberCard, {
        title: "O OneJur atendeu sozinho",
        value: "3 de 3",
        line: "Leads",
        sharedRows: true,
      }),
    );
    expect(shared).toContain("grid-template-rows:subgrid");
    expect(shared).toContain("grid-row:span 3");
    // A container's layout containment stops a subgrid: the number's row is the container, never the card.
    expect(shared.slice(0, shared.indexOf(">"))).not.toContain("@container");
    expect(shared).toContain('class="@container min-w-0"');
    expect(shared).toContain("align-self:start");
    expect(alone).not.toContain("align-self");
    expect(alone.slice(0, alone.indexOf(">"))).toContain("@container");
    const linked = renderToStaticMarkup(
      createElement(NumberCard, { title: "Reuniões do mês", value: 2, href: "/agenda", sharedRows: true }),
    );
    expect(linked).toContain("grid-template-rows:subgrid");
    const waiting = renderToStaticMarkup(
      createElement(NumberCard, { title: "Êxito", pending: "Ainda sem número", line: "No mês", sharedRows: true }),
    );
    expect(waiting).toContain("grid-row:span 4");
  });

  it("draws a state line in its state's mark, the pulse only while OneJur works", () => {
    const doing = renderToStaticMarkup(createElement(StateLine, { doing: "Escrevendo a peça" }));
    expect(doing).toContain('role="status"');
    expect(doing).toContain("animate-pulse");
    const done = renderToStaticMarkup(
      createElement(StateLine, { doing: "Procuração", tone: "done", aside: "Assinada", statusBelow: true }),
    );
    expect(done).not.toContain("animate-pulse");
    expect(done).toContain("bg-success-tint");
    expect(done).toContain("basis-full");
    const failed = renderToStaticMarkup(createElement(StateLine, { doing: "Envio", tone: "failed" }));
    expect(failed).toContain("bg-error-tint");
  });

  it("says a card's state in a chip, and a section's definition behind an i", () => {
    const card = renderToStaticMarkup(
      createElement(CardTitle, { state: { tone: "attention", label: "Falta a assinatura" }, children: "Procuração" }),
    );
    expect(card).toContain("Falta a assinatura");
    expect(card).toContain("bg-accent-3");
    const section = renderToStaticMarkup(
      createElement(SectionTitle, { hint: "O que o tribunal publicou.", as: "h3", children: "Publicações" }),
    );
    expect(section).toContain("<h3");
    expect(section).toContain('aria-label="O que é esta seção"');
  });

  it("draws one empty state for a board with no card, and the columns once one comes", () => {
    const columns = [
      { key: "a", title: "A fazer" },
      { key: "b", title: "Feito" },
    ];
    const draw = (cards: BoardCard[]) =>
      renderToStaticMarkup(
        createElement(Board<BoardCard>, {
          label: "Quadro de tarefas",
          columns,
          cards,
          renderCard: (card: BoardCard) => createElement("p", null, card.label),
          empty: createElement("p", null, "Nenhuma tarefa ainda"),
          words: boardWords,
        }),
      );
    const bare = draw([]);
    expect(bare).toContain("Nenhuma tarefa ainda");
    expect(bare).not.toContain("Nada aqui");
    expect(bare).not.toContain("A fazer");
    const full = draw([{ id: "1", column: "a", label: "Ligar para o cliente" }]);
    expect(full).toContain("A fazer");
    expect(full).toContain("Nada aqui");
  });

  it("follows a screen's value in the phone and the document fields, masked", () => {
    const phone = renderToStaticMarkup(
      createElement(PhoneField, { name: "whatsapp", label: "WhatsApp", value: "62998765432", onChange: () => {} }),
    );
    expect(phone).toContain('value="(62) 99876-5432"');
    expect(phone).toContain('inputMode="tel"');
    const cpf = renderToStaticMarkup(
      createElement(DocumentField, {
        name: "cpf",
        label: "CPF",
        value: "52998224725",
        onChange: () => {},
        invalidMessage: "Este CPF não confere.",
      }),
    );
    expect(cpf).toContain('value="529.982.247-25"');
    expect(cpf).not.toContain("Este CPF não confere.");
  });

  it("says beside a waiting primary what holds it", () => {
    const html = renderToStaticMarkup(
      createElement(SetupWizard, {
        steps: [
          {
            key: "um",
            label: "O escritório",
            title: "O escritório",
            content: null,
            canAdvance: false,
            holds: "Falta o endereço",
          },
          { key: "dois", label: "A equipe", title: "A equipe", content: null },
        ],
        index: 0,
        onIndexChange: () => {},
        words: wizardWords,
      }),
    );
    expect(html).toContain("Falta o endereço");
    expect(html).toMatch(/aria-describedby="[^"]+"[^>]*>Continuar|disabled=""[^>]*aria-describedby/u);
  });

  it("keeps a closed menu's list on the page, hidden", () => {
    const html = renderToStaticMarkup(
      createElement(MenuButton, {
        label: "A sua conta",
        trigger: "A",
        children: createElement("a", { href: "/sair" }, "Sair"),
      }),
    );
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("hidden");
    expect(html).toContain("Sair");
  });
});
