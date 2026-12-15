// What the copies' console says of a copy and of a drill (parity OP-033; docs/PLANO.md 4.8).
import { describe, expect, it } from "vitest";
import { drillLines, processUp, reportWords, sizeOf, type Drill } from "./report.ts";
import { refusals, t } from "./words.ts";

const DRILL: Drill = {
  id: 1,
  state: "passed",
  started_at: "2099-01-02T07:30:00Z",
  finished_at: "2099-01-02T07:40:00Z",
  dump_at: "2099-01-02T06:00:00Z",
  storage: "memory",
  tables_expected: 210,
  tables_restored: 210,
  restore_errors: 4,
  isolation: { ok: true, firms: 2, tables: 150, closed: 3, leaks: [], failed: [] },
  erasures_replayed: 2,
  report: "passed",
};

describe("the copies' console", () => {
  it("says a size in the units a person reads", () => {
    expect(sizeOf(null)).toBeNull();
    expect(sizeOf(900)).toBe("900 B");
    expect(sizeOf(1536)).toBe("1,5 kB");
    expect(sizeOf(250 * 1024 * 1024)).toBe("250 MB");
    expect(sizeOf(3.2 * 1024 ** 3)).toBe("3,2 GB");
  });

  it("says each step of a drill, the erasures before the reads", () => {
    const lines = drillLines(DRILL, (at) => at.slice(0, 10));
    expect(lines[0]).toBe("Cópia de 2099-01-02, restaurada em memória");
    expect(lines[1]).toBe("2 apagamentos refeitos antes de qualquer leitura");
    expect(lines).toContain("210 de 210 tabelas voltaram");
    expect(lines.some((l) => l.startsWith("Isolamento: nenhuma linha de outro escritório em 150 tabelas"))).toBe(true);
    expect(lines).toContain("4 comandos do próprio Supabase recusados pelo Postgres puro");
  });

  it("names the tables where a firm saw another's rows", () => {
    const leaked = drillLines(
      {
        ...DRILL,
        state: "failed",
        isolation: { ...DRILL.isolation!, ok: false, leaks: ["cases.cases", "msg.messages"] },
      },
      (at) => at,
    );
    expect(leaked).toContain("Isolamento falhou em 2 tabelas: cases.cases, msg.messages");
  });

  it("says a report's code in words, and a code it does not know as a code", () => {
    expect(reportWords("passed")).toBe("Restaurada, conferida e destruída.");
    expect(reportWords("tables_missing")).toBe("Faltaram tabelas que a cópia levava.");
    expect(reportWords("store_unavailable")).toBe("Parou com o código store_unavailable.");
    expect(reportWords(null)).toBeNull();
    expect(reportWords("restore_failed")).not.toMatch(/\{brand\}/u);
  });

  it("says always what a restore by such a copy costs the firms and the people", () => {
    const words = t("drills.consequence");
    for (const part of ["WhatsApp", "assinaturas", "logins de tribunal", "segundo fator", "entrar de novo"])
      expect(words).toContain(part);
  });

  it("takes the copies' process as up only while it beats", () => {
    const now = Date.parse("2099-01-02T07:00:00Z");
    expect(processUp(null, now)).toBe(false);
    expect(processUp("2099-01-02T06:50:00Z", now)).toBe(true);
    expect(processUp("2099-01-02T06:40:00Z", now)).toBe(false);
  });

  it("has words for every refusal its acts may answer", () => {
    for (const [code, words] of Object.entries(refusals())) expect(words, code).not.toBe(t("error.failed"));
  });
});
