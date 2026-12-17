// What the attendance's list and conversation say (the review of 2026-12-17): the row's state by the rule of "Esperando
// você", the day of a time, who wrote last, what holds the field to write and why a message did not go.
import { describe, expect, it } from "vitest";
import { byDay, failedWords, kindWords, previewWords, replyHold, rowState, rowTime } from "./inbox.ts";
import { t } from "./words.ts";

// 2026-12-17, 15:00 in Brasília.
const now = new Date("2026-12-17T18:00:00Z");
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

describe("the time of a row", () => {
  it("says the hour today, ontem yesterday, the day this year and the whole day before", () => {
    expect(rowTime("2026-12-17T14:46:00Z", now)).toBe("11:46");
    expect(rowTime("2026-12-16T14:46:00Z", now)).toBe(t("inbox.time.yesterday"));
    expect(rowTime("2026-12-02T14:46:00Z", now)).toBe("02/12");
    expect(rowTime("2025-11-02T14:46:00Z", now)).toBe("02/11/2025");
  });

  it("reads the day in Brasília: past nine at night in UTC is still today there", () => {
    expect(rowTime("2026-12-17T02:30:00Z", now)).toBe(t("inbox.time.yesterday"));
  });
});

describe("the days of a thread", () => {
  it("splits the lines by day, in order, each with its heading", () => {
    const days = byDay(
      [{ at: "2026-12-12T13:00:00Z" }, { at: "2026-12-16T13:00:00Z" }, { at: "2026-12-17T13:00:00Z" }, { at: ago(5) }],
      now,
    );
    expect(days.map((d) => [d.heading, d.items.length])).toEqual([
      ["12/12/2026", 1],
      [t("inbox.day.yesterday"), 1],
      [t("inbox.day.today"), 2],
    ]);
  });
});

describe("where a row stands", () => {
  const row = { owes: null, holder: "onejur" as const, held_by: null, waits_since: null, wait_owner: null };

  it("says what it owes the reader first, in the colour of attention, with how long the client waits", () => {
    const state = rowState({ ...row, owes: "called", waits_since: ago(180), wait_owner: "team" }, now);
    expect(state).toEqual({
      text: t("inbox.owes.called"),
      tone: "attention",
      wait: t("inbox.waits_hours", { count: 3 }),
    });
    expect(rowState({ ...row, owes: "draft" }, now).text).toBe(t("inbox.owes.draft"));
    expect(rowState({ ...row, owes: "meeting" }, now).text).toBe(t("inbox.owes.meeting"));
  });

  it("says OneJur is answering while its turn runs, and late past it, never a wait that asks nothing", () => {
    expect(rowState({ ...row, waits_since: ago(3), wait_owner: "onejur" }, now)).toEqual({
      text: t("inbox.onejur_answering"),
      tone: "working",
      wait: null,
    });
    expect(rowState({ ...row, waits_since: ago(16), wait_owner: "onejur" }, now).tone).toBe("failure");
  });

  it("says how long the client waits only on the team's turn or past the long wait", () => {
    const person = { ...row, holder: "person" as const, held_by: "Ana" };
    expect(rowState({ ...person, waits_since: ago(20), wait_owner: "team" }, now)).toEqual({
      text: t("inbox.holder.person", { name: "Ana" }),
      tone: "info",
      wait: t("inbox.waits_minutes", { count: 20 }),
    });
    expect(rowState(row, now)).toEqual({ text: t("inbox.holder.onejur"), tone: "info", wait: null });
  });
});

describe("the last message of a row", () => {
  const row = {
    last_preview: "Vou ver e te retorno.",
    last_author: "client" as const,
    last_by: null,
    last_by_me: null,
  };

  it("says who wrote it when it was not the client", () => {
    expect(previewWords(row)).toBe("Vou ver e te retorno.");
    expect(previewWords({ ...row, last_author: "onejur" })).toBe(t("inbox.last.onejur", { text: row.last_preview }));
    expect(previewWords({ ...row, last_author: "person", last_by: "Ana", last_by_me: false })).toBe(
      t("inbox.last.person", { name: "Ana", text: row.last_preview }),
    );
    expect(previewWords({ ...row, last_author: "person", last_by: "Ana", last_by_me: true })).toBe(
      t("inbox.last.me", { text: row.last_preview }),
    );
    expect(previewWords({ ...row, last_author: "phone" })).toBe(t("inbox.last.phone", { text: row.last_preview }));
  });
});

describe("what holds the field to write", () => {
  it("says the number switched off first, then the 24 hours past", () => {
    expect(replyHold({ number_active: false, window_until: "2026-12-18T10:00:00Z" })).toBe("number_off");
    expect(replyHold({ number_active: true, window_until: null })).toBe("window_closed");
    expect(replyHold({ number_active: true, window_until: "2026-12-18T10:00:00Z" })).toBeNull();
  });
});

describe("a message in words", () => {
  it("says why a message did not go, the vendor's refusal and an unknown code included", () => {
    expect(failedWords("window_closed")).toBe(t("inbox.failed.window_closed"));
    expect(failedWords("rejected_policy")).toBe(t("inbox.failed.rejected"));
    expect(failedWords("131999")).toBe(t("inbox.failed.platform"));
    expect(failedWords(null)).toBe(t("inbox.failed.platform"));
  });

  it("says what a message with no words is, never the code of its kind", () => {
    expect(kindWords({ kind: "image" })).toBe(t("inbox.kind.image"));
    expect(kindWords({ kind: "something_new" })).toBe(t("inbox.kind.other"));
  });
});
