// The decisions grouped as the screen shows them (parity IA-023): the core's by stage in the case's order, each
// module's after, in a group of its own named after the module.
import { describe, expect, it } from "vitest";
import { groupDecisions } from "./rules.ts";

const row = (key: string, stage: string, position: number, module_key: string | null = null) => ({
  key,
  stage,
  position,
  module_key,
  module_name: module_key ? "Direito do Passageiro" : null,
});

describe("the decisions on the screen", () => {
  it("groups the core's by stage, in the order of the case, and a module's last, under its name", () => {
    const groups = groupDecisions([
      row("chronology", "documentos", 230),
      row("file_or_hold", "processos", 350, "passageiro"),
      row("reply_client", "atendimento", 110),
      row("document_check", "documentos", 220),
      row("open_case_from_djen", "atendimento", 140, "passageiro"),
    ]);
    expect(groups.map((g) => [g.key, g.module, g.decisions.map((d) => d.key)])).toEqual([
      ["atendimento", null, ["reply_client"]],
      ["documentos", null, ["document_check", "chronology"]],
      ["passageiro", "Direito do Passageiro", ["open_case_from_djen", "file_or_hold"]],
    ]);
  });

  it("leaves out a stage with no decision", () => {
    expect(groupDecisions([])).toEqual([]);
  });
});
