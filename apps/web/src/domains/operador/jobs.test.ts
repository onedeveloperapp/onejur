import { expect, test } from "vitest";
import { registry } from "../../infra/worker/registry.ts";
import { cadence, firmsLine, jobName, keptFor, lasted } from "./views/jobs.ts";

test("every kind of work the worker knows has a name in the console", () => {
  const unnamed = registry()
    .map((k) => k.kind)
    .filter((kind) => jobName(kind) === kind);
  expect(unnamed).toEqual([]);
  expect(jobName("tests.eco")).toBe("tests.eco");
});

test("a cadence in words", () => {
  expect(cadence(600)).toBe("a cada 10 minutos");
  expect(cadence(60)).toBe("a cada minuto");
  expect(cadence(3600)).toBe("a cada hora");
  expect(cadence(7200)).toBe("a cada 2 horas");
  expect(cadence(86_400)).toBe("todo dia");
  expect(cadence(172_800)).toBe("a cada 2 dias");
});

test("how long a run took", () => {
  expect(lasted(null)).toBeNull();
  expect(lasted(40)).toBe("40 ms");
  expect(lasted(1500)).toBe("1,5 s");
});

test("the firms a failure touched", () => {
  expect(firmsLine([])).toBeNull();
  expect(firmsLine(["A", "B"])).toBe("A, B");
  expect(firmsLine(["A", "B", "C", "D", "E"])).toBe("A, B, C e mais 2");
});

test("how long a class is kept", () => {
  expect(keptFor({ months: 12, days: null })).toBe("12 meses");
  expect(keptFor({ months: null, days: 30 })).toBe("30 dias");
  expect(keptFor({ months: 1, days: null })).toBe("1 mês");
  expect(keptFor({ months: null, days: 1 })).toBe("1 dia");
  expect(keptFor({ months: null, days: null })).toBe("Sem prazo");
});
