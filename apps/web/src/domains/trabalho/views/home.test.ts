// The Hoje's period, times, greeting and moves (parity TR-001, TR-003): 7 days unless asked; today from Brasília's
// midnight; a time read as a person reads it; the greeting by Brasília's hour.
import { describe, expect, it } from "vitest";
import { brasiliaDayStart, durationSaid, greetingOf, moveOf, periodOf } from "./home.ts";

const now = new Date("2099-03-10T14:30:00-03:00");

describe("the Hoje", () => {
  it("shows 7 days unless asked, and today from Brasília's midnight", () => {
    expect(periodOf(undefined, now).key).toBe("7-dias");
    expect(periodOf("qualquer", now).key).toBe("7-dias");
    expect(periodOf("hoje", now).from.toISOString()).toBe("2099-03-10T03:00:00.000Z");
    expect(periodOf("30-dias", now).from.toISOString()).toBe("2099-02-08T17:30:00.000Z");
    expect(brasiliaDayStart(new Date("2099-03-11T01:00:00Z")).toISOString()).toBe("2099-03-10T03:00:00.000Z");
  });

  it("says a wait as a person reads it", () => {
    expect(durationSaid(null)).toBeNull();
    expect(durationSaid(20)).toEqual({ value: "1", unit: "under" });
    expect(durationSaid(600)).toEqual({ value: "10", unit: "min" });
    expect(durationSaid(5400)).toEqual({ value: "1,5", unit: "h" });
    expect(durationSaid(40000)).toEqual({ value: "11", unit: "h" });
  });

  it("greets by Brasília's hour and says how a number moved", () => {
    expect(greetingOf(new Date("2099-03-10T09:00:00-03:00"))).toBe("morning");
    expect(greetingOf(new Date("2099-03-10T13:00:00-03:00"))).toBe("afternoon");
    expect(greetingOf(new Date("2099-03-10T20:00:00-03:00"))).toBe("evening");
    expect(moveOf(5, 3)).toEqual({ way: "up", by: 2 });
    expect(moveOf(1, 4)).toEqual({ way: "down", by: 3 });
    expect(moveOf(2, 2)).toEqual({ way: "same", by: 0 });
    expect(moveOf(2, null)).toBeNull();
  });
});
