// What waits for the person, as the drawer lists it: words from the catalog or general words, never a "{name}"; when
// it is due in São Paulo's days; where it opens; and a notice's link only inside the app.
import { describe, expect, it } from "vitest";
import type { AttentionRow, BellRow } from "../queries.ts";
import { attentionGroups, attentionItems, noticeItems } from "./waiting.tsx";

const now = new Date("2026-12-10T15:00:00-03:00");

function row(over: Partial<AttentionRow>): AttentionRow {
  return {
    id: 1,
    kind: "casos.aprovar_peca",
    grp: "casos",
    icon: "peca",
    message_key: "casos.nao_existe",
    place: null,
    subject_type: "case",
    subject_id: "x",
    case_id: null,
    since: new Date("2026-12-10T14:40:00-03:00"),
    due_at: null,
    late_at: null,
    detail: {},
    counts: true,
    ...over,
  };
}

describe("the lines of what waits", () => {
  it("says a line whose words are missing in general words, and still lists it", () => {
    const [item] = attentionItems([row({})], now);
    expect(item).toMatchObject({ title: "Algo espera você.", line: "há 20 minutos", tone: "primary" });
    expect(item?.due).toBeUndefined();
    expect(item?.href).toBeUndefined();
  });

  it("marks what is late, due today or tomorrow, and dates the rest", () => {
    const items = attentionItems(
      [
        row({ id: 1, late_at: new Date("2026-12-10T09:00:00-03:00") }),
        row({ id: 2, due_at: new Date("2026-12-10T23:00:00-03:00") }),
        row({ id: 3, due_at: new Date("2026-12-11T08:00:00-03:00") }),
        row({ id: 4, due_at: new Date("2026-12-15T08:00:00-03:00") }),
        row({ id: 5, due_at: new Date("2026-12-09T08:00:00-03:00") }),
      ],
      now,
    );
    expect(items.map((i) => [i.due?.label, i.due?.late ?? false, i.tone])).toEqual([
      ["Atrasado", true, "error"],
      ["Hoje", false, "warning"],
      ["Amanhã", false, "warning"],
      ["15/12", false, "primary"],
      ["Atrasado", true, "error"],
    ]);
  });

  it("opens the page its kind names before the case, and never a page outside the app", () => {
    const items = attentionItems(
      [
        row({ id: 1, place: "/settings/suporte", case_id: "x" }),
        row({ id: 2, place: "//fora.example/x" }),
        row({ id: 3, place: "https://fora.example/x", case_id: "y" }),
      ],
      now,
    );
    expect(items.map((i) => i.href)).toEqual(["/settings/suporte", undefined, "/casos/y"]);
  });

  it("opens the line's case", () => {
    const [item] = attentionItems([row({ case_id: "6f1c2b9e-0000-4000-8000-000000000001" })], now);
    expect(item?.href).toBe("/casos/6f1c2b9e-0000-4000-8000-000000000001");
  });

  it("follows a notice's link only inside the app, and says which notices are new", () => {
    const notice = (id: number, link: string | null, isNew: boolean): BellRow => ({
      id,
      kind: "plataforma.aviso",
      message_key: "plataforma.nao_existe",
      params: {},
      link,
      created_at: new Date("2026-12-10T14:00:00-03:00"),
      is_new: isNew,
    });
    const items = noticeItems(
      [notice(1, "/casos/x", true), notice(2, "https://fora.example", false), notice(3, "//fora.example", false)],
      now,
    );
    expect(items.map((i) => i.href)).toEqual(["/casos/x", undefined, undefined]);
    expect(items[0]).toMatchObject({ title: "Um aviso do OneJur.", line: "há 1 hora · novo", tone: "primary" });
    expect(items[1]?.tone).toBe("neutral");
  });
});

describe("the groups of what waits (TR-004, TR-012)", () => {
  it("puts each line in its group, and what another function decides in Para conferir", () => {
    const groups = attentionGroups(
      [
        row({ id: 1, late_at: new Date("2026-12-10T10:00:00-03:00") }),
        row({ id: 2, due_at: new Date("2026-12-09T12:00:00-03:00") }),
        row({ id: 3, due_at: new Date("2026-12-12T12:00:00-03:00") }),
        row({ id: 4 }),
        row({ id: 5, due_at: new Date("2026-12-30T12:00:00-03:00") }),
        row({ id: 6, counts: false, due_at: new Date("2026-12-01T12:00:00-03:00") }),
      ],
      now,
    );
    expect(groups.map((g) => [g.group, g.rows.map((r) => r.id)])).toEqual([
      ["late", [1, 2]],
      ["today", [3]],
      ["one", [4, 5]],
      ["review", [6]],
    ]);
  });
});
