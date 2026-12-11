// Times as a person in Brazil reads them, the same on the server and in the browser.
import { describe, expect, it } from "vitest";
import { initials } from "./avatar.tsx";
import { clock, dayOf, daysFromToday, shortDay, shownDay } from "./time.ts";
import { ago } from "./words.ts";

describe("the kit's times", () => {
  it("says the clock and the day in São Paulo, whatever the machine's zone", () => {
    const at = new Date("2026-12-10T13:42:00Z");
    expect(clock(at)).toBe("10:42");
    expect(dayOf(new Date("2026-12-11T02:30:00Z"))).toBe("2026-12-10");
    expect(shortDay(at)).toBe("10/12");
    expect(shownDay(new Date("2026-12-11T02:30:00Z"))).toBe("10/12/2026");
  });

  it("counts calendar days in São Paulo, not 24-hour spans", () => {
    const now = new Date("2026-12-10T23:00:00-03:00");
    expect(daysFromToday(new Date("2026-12-11T00:30:00-03:00"), now)).toBe(1);
    expect(daysFromToday(new Date("2026-12-10T08:00:00-03:00"), now)).toBe(0);
    expect(daysFromToday(new Date("2026-12-09T23:59:00-03:00"), now)).toBe(-1);
  });

  it("says how long ago in whole units", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    expect(ago(new Date("2026-12-10T11:59:40Z"), now)).toBe("agora");
    expect(ago(new Date("2026-12-10T11:59:00Z"), now)).toBe("há 1 minuto");
    expect(ago(new Date("2026-12-10T11:40:00Z"), now)).toBe("há 20 minutos");
    expect(ago(new Date("2026-12-10T10:00:00Z"), now)).toBe("há 2 horas");
    expect(ago(new Date("2026-12-08T12:00:00Z"), now)).toBe("há 2 dias");
  });

  it("draws a person by the first and last initials", () => {
    expect(initials("Ana Exemplo")).toBe("AE");
    expect(initials("maria da silva exemplo")).toBe("ME");
    expect(initials("Ana")).toBe("A");
  });
});
