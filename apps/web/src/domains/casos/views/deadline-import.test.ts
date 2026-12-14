// The rule of the open deadlines brought from the previous system (parity TB-044). Every number and text here is
// invented: lawsuits of the year 2099.
import { composeCnj, formatCnj } from "@onejur/rules/cnj";
import { describe, expect, it } from "vitest";
import {
  actNamed,
  businessDaysApart,
  deadlineCounts,
  decideDeadlineLines,
  deadlineLinesInput,
  numbersOf,
  previousDayDifference,
  wordsKey,
  type DeadlineContext,
  type DeadlineLineIn,
} from "./deadline-import.ts";

const ACTS: DeadlineContext["acts"] = [
  { slug: "manifestacao", name: "Manifestação (sem prazo fixado)", days: 5, counting: "business" },
  { slug: "replica", name: "Réplica à contestação", days: 15, counting: "business" },
  { slug: "recurso_inominado", name: "Recurso inominado", days: 10, counting: "business" },
  {
    slug: "preparo_recurso_inominado",
    name: "Preparo do recurso inominado (48 horas)",
    days: 2,
    counting: "calendar",
  },
  {
    slug: "contrarrazoes_recurso_inominado",
    name: "Contrarrazões ao recurso inominado",
    days: 10,
    counting: "business",
  },
];

const GOIAS = composeCnj({ sequence: 5000123, year: 2099, court: "09", origin: 51 });
const OTHER = composeCnj({ sequence: 1000234, year: 2099, court: "26", origin: 100 });

const context = (open: DeadlineContext["lawsuits"][number]["open"] = []): DeadlineContext => ({
  today: "2099-03-02",
  acts: ACTS,
  lawsuits: [{ id: "lawsuit-1", cnj: GOIAS, open }],
});

const line = (n: number, extra: Partial<DeadlineLineIn> = {}): DeadlineLineIn => ({
  line: n,
  cnj: formatCnj(GOIAS)!,
  title: "Contrarrazões ao recurso inominado",
  due_on: "2099-03-20",
  starts_on: null,
  starts_unread: false,
  responsible: null,
  ...extra,
});

describe("the words of a deadline", () => {
  it("name the longest act they hold whole, a parenthesis of the act's name left out", () => {
    expect(actNamed("Contrarrazões ao recurso inominado", ACTS)).toBe("contrarrazoes_recurso_inominado");
    expect(actNamed("Preparo do recurso inominado", ACTS)).toBe("preparo_recurso_inominado");
    expect(actNamed("MANIFESTAÇÃO sobre o laudo pericial", ACTS)).toBe("manifestacao");
    expect(actNamed("Réplica", ACTS)).toBeNull();
    expect(wordsKey("  Réplica à   contestação. ")).toBe("replica a contestacao");
  });

  it("count business days between two days, Monday to Friday", () => {
    expect(businessDaysApart("2099-03-20", "2099-03-20")).toBe(0);
    // 2099-03-20 is a Friday: the Monday after is one business day away.
    expect(businessDaysApart("2099-03-20", "2099-03-23")).toBe(1);
    expect(businessDaysApart("2099-03-23", "2099-03-20")).toBe(1);
    expect(businessDaysApart("2099-03-20", "2099-03-24")).toBe(2);
    expect(previousDayDifference("2099-03-20", "2099-03-24")).toEqual({ days: 2, earlier: "previous" });
    expect(previousDayDifference("2099-03-24", "2099-03-23")).toEqual({ days: 1, earlier: "counted" });
    // A Saturday counts for nothing: from it to the Tuesday after, two business days.
    expect(previousDayDifference("2099-03-24", "2099-03-21")).toEqual({ days: 2, earlier: "counted" });
    expect(previousDayDifference("2099-03-24", "2099-03-24")).toBeNull();
    expect(previousDayDifference("2099-03-24", null)).toBeNull();
  });
});

describe("a line of the previous system's spreadsheet", () => {
  it("goes to the queue, counted from its start by the act its words name, or on the old day when it has none", () => {
    const [counted, uncounted, noTerm] = decideDeadlineLines(
      [
        line(2, { starts_on: "2099-03-05", responsible: " Ana " }),
        line(3, { title: "Contrarrazões ao recurso inominado", due_on: "2099-04-20" }),
        line(4, { title: "Manifestação sobre o laudo", due_on: "2099-05-20", starts_on: "2099-05-02" }),
      ],
      context(),
    );
    expect(counted).toMatchObject({
      outcome: "queued",
      cnj: GOIAS,
      lawsuit: "lawsuit-1",
      act: "contrarrazoes_recurso_inominado",
      count: { days: 10, counting: "business" },
      responsible: "Ana",
      repeats: null,
    });
    expect(uncounted).toMatchObject({ outcome: "queued", count: null, act: "contrarrazoes_recurso_inominado" });
    // A manifestation has no term of its own: its day is the previous system's.
    expect(noTerm).toMatchObject({ outcome: "queued", act: "manifestacao", count: null });
  });

  it("is the same deadline only when it names the same act or says the same words, and says which it may repeat", () => {
    const open = [
      { id: "kept", title: "Réplica à contestação", act: "replica", day: "2099-03-20", brought: false },
      { id: "other", title: "Embargos de declaração", act: null, day: "2099-03-23", brought: false },
    ];
    const [same, near, far] = decideDeadlineLines(
      [
        line(2, { title: "Réplica à contestação", due_on: "2099-03-23" }),
        line(3, { title: "Manifestação sobre o laudo", due_on: "2099-03-23" }),
        line(4, { title: "Manifestação sobre o laudo", due_on: "2099-03-30" }),
      ],
      context(open),
    );
    expect(same).toMatchObject({ outcome: "already", holds: "kept", same_line: null });
    // A business day near, in other words: brought, never dropped, saying the nearest it may repeat.
    expect(near).toMatchObject({
      outcome: "queued",
      repeats: "other",
      twin: { title: "Embargos de declaração", day: "2099-03-23" },
    });
    expect(far).toMatchObject({ outcome: "queued", repeats: null, twin: null });
  });

  it("is the same as an earlier line of the spreadsheet, and never repeats a deadline the old system also gave", () => {
    const [first, again, other] = decideDeadlineLines(
      [line(2), line(5), line(6, { title: "Recurso inominado", due_on: "2099-03-20" })],
      context([{ id: "brought", title: "Emenda", act: null, day: "2099-03-20", brought: true }]),
    );
    expect(first).toMatchObject({ outcome: "queued", repeats: null });
    expect(again).toMatchObject({ outcome: "already", holds: null, same_line: 2 });
    expect(other).toMatchObject({ outcome: "queued", repeats: null });
  });

  it("is past when the previous system's day went by, and left out with why when it cannot be read", () => {
    const decided = decideDeadlineLines(
      [
        line(2, { due_on: "2099-03-01" }),
        line(3, { cnj: "" }),
        line(4, { cnj: "5,00012E+19" }),
        line(5, { cnj: "1234" }),
        line(6, { title: " " }),
        line(7, { due_on: null }),
        line(8, { starts_on: "2099-03-25" }),
        line(9, { starts_unread: true }),
        line(10, { cnj: formatCnj(OTHER)! }),
      ],
      context(),
    );
    expect(decided.map((d) => [d.outcome, d.code])).toEqual([
      ["past", null],
      ["refused", "missing_cnj"],
      ["refused", "imprecise_cnj"],
      ["refused", "invalid_cnj"],
      ["refused", "invalid_title"],
      ["refused", "invalid_due_on"],
      ["refused", "invalid_starts_on"],
      ["refused", "invalid_starts_on"],
      ["refused", "not_in_firm"],
    ]);
    expect(decided[3]).toMatchObject({ cnj: null, cnj_text: "1234" });
    expect(deadlineCounts(decided)).toEqual({ queued: 0, already: 0, past: 1, refused: 8 });
  });

  it("keeps what to do within the deadline's limit, cut at a word", () => {
    const [long] = decideDeadlineLines([line(2, { title: `Recurso ${"inominado ".repeat(30)}` })], context());
    expect(long!.title!.length).toBeLessThanOrEqual(160);
    expect(long!.title!.endsWith("inominado")).toBe(true);
  });

  it("asks the database only about the numbers it can read, once each, and takes at most a thousand lines", () => {
    expect(numbersOf([line(2), line(3), line(4, { cnj: "1234" })])).toEqual([GOIAS]);
    expect(deadlineLinesInput.safeParse([]).success).toBe(false);
    expect(deadlineLinesInput.safeParse(Array.from({ length: 1001 }, (_, n) => line(n + 2))).success).toBe(false);
  });
});
