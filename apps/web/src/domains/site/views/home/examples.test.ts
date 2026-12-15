// The home's figures hold to the product's rules (parity SP-015): the deadline the calendar draws is the one
// `computeDeadline` counts, the package's names are the ones `planFiling` gives, the lawsuits are of 2099 with their
// check digits, the window's columns hold what they show, and nothing drawn names the first module.
import { isValidCnj } from "@onejur/rules/cnj";
import { describe, expect, it } from "vitest";
import words from "../../messages.pt-BR.json" with { type: "json" };
import {
  calendarMonthOf,
  dayInWords,
  EXAMPLE_DEADLINE,
  EXAMPLE_IMPORT,
  EXAMPLE_PACKAGE,
  EXAMPLE_PACKAGE_NAMES,
  EXAMPLE_PERSON,
  EXAMPLE_WINDOW,
  importLines,
  monthInWords,
  RADAR_LAWSUITS,
  weekdayOf,
} from "./examples.ts";

const catalog = words as Record<string, string>;

describe("the home's example figures", () => {
  it("counts the example deadline as the page describes it", () => {
    expect(EXAMPLE_DEADLINE.ok).toBe(true);
    if (!EXAMPLE_DEADLINE.ok) return;
    const count = EXAMPLE_DEADLINE.result;
    expect(count.publishedOn).toBe("2026-11-05");
    expect(count.startsOn).toBe("2026-11-06");
    expect(count.dueOn).toBe("2026-11-27");
    expect(count.days).toBe(15);
    expect(count.skipped).toEqual([
      { from: "2026-11-20", to: "2026-11-20", reason: "holiday", label: expect.any(String) },
    ]);
    expect(count.moved).toBeNull();
    // Nothing the count could not know: the figure shows no note of an assumption.
    expect(count.assumptions).toEqual([]);
    // The words the label is filled with, as the page fills them.
    expect(monthInWords(2026, 11)).toBe("novembro de 2026");
    expect(dayInWords(count.publishedOn!)).toBe("5 de novembro");
    expect(dayInWords(count.dueOn)).toBe("27 de novembro");
    expect(dayInWords(count.skipped[0]!.from)).toBe("20 de novembro");
    expect(weekdayOf(count.dueOn)).toBe("sexta-feira");
    expect(catalog["home.deadline.label"]).toContain("{days} dias úteis");
  });

  it("draws the month as the rule counted it", () => {
    if (!EXAMPLE_DEADLINE.ok) throw new Error("the example counts");
    const month = calendarMonthOf(EXAMPLE_DEADLINE.result);
    expect([month.year, month.month]).toEqual([2026, 11]);
    // November 2026 opens on a Sunday, so its first week has no blank before it.
    expect(month.leading).toBe(0);
    expect(month.days).toHaveLength(30);
    const of = (kind: string) => month.days.filter((day) => day.kind === kind).map((day) => day.day);
    expect(of("published")).toEqual([5]);
    expect(of("holiday")).toEqual([20]);
    expect(of("due")).toEqual([27]);
    // Fifteen business days, the last of them the day it ends.
    expect(of("counted").length + of("due").length).toBe(15);
    expect(of("counted")).toEqual([6, 9, 10, 11, 12, 13, 16, 17, 18, 19, 23, 24, 25, 26]);
  });

  it("names the example package as the page describes it", () => {
    expect(EXAMPLE_PACKAGE.ready).toBe(true);
    expect(EXAMPLE_PACKAGE_NAMES).toEqual([
      "01-peticao-inicial.pdf",
      "02-procuracao-mariana-souza.pdf",
      "03-documento-de-identidade-mariana-souza.pdf",
      "04-comprovante-de-endereco-mariana-souza.pdf",
      "05-comprovante-de-gastos.pdf",
    ]);
    // The label says the files in the package's order.
    const label = catalog["home.package.label"]!;
    const said = ["petição inicial", "procuração", "identidade", "comprovante de endereço", "comprovante de gastos"];
    const at = said.map((part) => label.indexOf(part));
    expect(at.every((index) => index >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it("uses lawsuits of 2099 with their check digits, and one on purpose without them", () => {
    for (const number of RADAR_LAWSUITS) {
      expect(number).toContain(".2099.");
      expect(isValidCnj(number), number).toBe(true);
    }
    const unread = EXAMPLE_IMPORT.rows.filter((row) => row.kind === "unread");
    for (const row of EXAMPLE_IMPORT.rows) {
      expect(row.number).toContain(".2099.");
      expect(isValidCnj(row.number), row.number).toBe(row.kind !== "unread");
    }
    expect(unread).toHaveLength(1);
    expect(importLines()).toBe(1240);
  });

  it("keeps the home's drawn screens off the first module", () => {
    // The site names a module at most in a line, never in the drawn screens (.claude/rules/marketing.md).
    for (const name of EXAMPLE_PACKAGE_NAMES) expect(name).not.toMatch(/embarque|voo|passagem/u);
    const drawn = Object.entries(catalog)
      .filter(([key]) =>
        /^home\.(?:title|subtitle|badge|window|chat|radar|docs|piece|deadline|package|typing|autonomy|models|import)\b/u.test(
          key,
        ),
      )
      .map(([, text]) => text);
    expect(drawn.length).toBeGreaterThan(50);
    for (const text of drawn) expect(text).not.toMatch(/embarque|\bvoo\b|passagem|companhia|passageiro/iu);
  });

  it("has every column of the window hold what it shows, the longest at the step first", () => {
    for (const column of EXAMPLE_WINDOW.columns) {
      expect(column.total).toBeGreaterThan(column.cases.length);
      const days = column.cases.map((item) => item.days);
      expect(days).toEqual([...days].sort((a, b) => b - a));
    }
    const find = (step: string, seq: number) =>
      EXAMPLE_WINDOW.columns.find((column) => column.step === step)?.cases.find((item) => item.seq === seq);
    // The case the loose card says OneJur is writing is at that step, with OneJur, and it is the client's of the chat.
    expect(find("drafting", EXAMPLE_WINDOW.writing)?.holder).toBe("onejur");
    expect(find("drafting", EXAMPLE_WINDOW.writing)?.client).toBe(EXAMPLE_PERSON);
    // The two the window says wait for a person are with the firm, at the steps their words name.
    expect(find("drafting", EXAMPLE_WINDOW.review)?.holder).toBe("firm");
    expect(find("filing", EXAMPLE_WINDOW.file)?.holder).toBe("firm");
  });

  it("says the filing as the owner's sentence says it, with no promise the copy may not make", () => {
    expect(catalog["home.faq.6.answer"]).toBe(
      "O {brand} monta o pacote de protocolo. O advogado protocola com o próprio login, ou aprova o lote que o {brand} envia na tela do tribunal; onde o tribunal abre o canal oficial, o {brand} protocola por ele, como o escritório escolheu.",
    );
    expect(catalog["home.subtitle"]).toContain("O escritório escolhe o que uma pessoa revisa.");
    const home = Object.entries(catalog).filter(([key]) => key.startsWith("home."));
    for (const [key, text] of home) {
      expect(text, key).not.toMatch(/faz o resto|no controle de cada decisão|piloto|lista de espera/iu);
    }
  });
});
