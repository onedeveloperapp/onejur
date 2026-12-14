// What the Hoje computes of its reads (parity TR-001, TR-003, TR-005): the period it shows from the address (7 days
// unless asked), today being compared with yesterday up to the same hour; a time said as a person reads it; the
// greeting by Brasília's hour; and how a number moved against the span just before. Pure.

export type PeriodKey = "hoje" | "7-dias" | "30-dias";
export const PERIODS: readonly PeriodKey[] = ["hoje", "7-dias", "30-dias"];

const BRASILIA_OFFSET_MS = 3 * 60 * 60 * 1000;

/** The start of the day in Brasília (UTC−3, no summer time since 2019) of an instant. */
export function brasiliaDayStart(at: Date): Date {
  const local = new Date(at.getTime() - BRASILIA_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + BRASILIA_OFFSET_MS);
}

export function periodOf(asked: string | undefined, now: Date): { key: PeriodKey; from: Date; to: Date } {
  const key: PeriodKey = PERIODS.includes(asked as PeriodKey) ? (asked as PeriodKey) : "7-dias";
  const day = 24 * 60 * 60 * 1000;
  const from = key === "hoje" ? brasiliaDayStart(now) : new Date(now.getTime() - (key === "7-dias" ? 7 : 30) * day);
  return { key, from, to: now };
}

/** A median wait as a person reads it, or null when nothing was measured. */
export function durationSaid(seconds: number | null): { value: string; unit: "min" | "h" | "under" } | null {
  if (seconds === null || !Number.isFinite(seconds)) return null;
  if (seconds < 60) return { value: "1", unit: "under" };
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return { value: String(minutes), unit: "min" };
  const hours = minutes / 60;
  return {
    value: hours.toLocaleString("pt-BR", { maximumFractionDigits: hours < 10 ? 1 : 0 }),
    unit: "h",
  };
}

export type Greeting = "morning" | "afternoon" | "evening";

export function greetingOf(now: Date): Greeting {
  const hour = new Date(now.getTime() - BRASILIA_OFFSET_MS).getUTCHours();
  return hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
}

/** How a number moved against the span before: up, down or the same, with by how much; null with nothing before. */
export function moveOf(now: number | null, before: number | null): { way: "up" | "down" | "same"; by: number } | null {
  if (now === null || before === null) return null;
  if (now === before) return { way: "same", by: 0 };
  return { way: now > before ? "up" : "down", by: Math.abs(now - before) };
}
