// The next meeting hours of a lawyer (the review of 2026-12-17, atendimento-26).
import { describe, expect, it } from "vitest";
import { nextSpan, shortSpan } from "./hours.ts";

describe("the next span of the Horários tab", () => {
  it("starts on Monday at nine when there is none", () => {
    expect(nextSpan([], 30)).toEqual({ dia: 1, de: "09:00", ate: "09:30" });
  });

  it("starts where the day's last span ends, one meeting long, never across it", () => {
    expect(nextSpan([{ dia: 1, de: "09:00", ate: "12:00" }], 45)).toEqual({ dia: 1, de: "12:00", ate: "12:45" });
    expect(
      nextSpan(
        [
          { dia: 1, de: "14:00", ate: "18:00" },
          { dia: 1, de: "09:00", ate: "12:00" },
        ],
        30,
      ),
    ).toEqual({ dia: 1, de: "18:00", ate: "18:30" });
  });

  it("passes to the next day when the day has no room, and says none when no day has", () => {
    expect(nextSpan([{ dia: 6, de: "09:00", ate: "23:50" }], 30)).toEqual({ dia: 0, de: "09:00", ate: "09:30" });
    const full = [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, de: "00:00", ate: "23:59" }));
    expect(nextSpan(full, 15)).toBeNull();
  });

  it("says a span shorter than one meeting", () => {
    expect(shortSpan({ de: "09:00", ate: "09:20" }, 30)).toBe(true);
    expect(shortSpan({ de: "09:00", ate: "09:30" }, 30)).toBe(false);
  });
});
