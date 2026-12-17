import { describe, expect, it } from "vitest";
import { petitionInForce, usesInForce, usesWithout, type FirmModelLike, type PlatformModelLike } from "./uses.ts";

const firm = (over: Partial<FirmModelLike>): FirmModelLike => ({
  id: "f",
  name: "Petição do escritório",
  document: "peticao",
  proceeding_kind: null,
  area_id: null,
  module_key: null,
  is_default: true,
  ...over,
});

const platform = (over: Partial<PlatformModelLike>): PlatformModelLike => ({
  id: "p",
  name: "Petição da plataforma",
  document: "peticao",
  proceeding_kind: null,
  module_key: "passageiro",
  is_default: true,
  provisional: true,
  ...over,
});

const AREA = { id: "a1", name: "Consumidor" };

describe("the petition OneJur writes a case from (worker.piece_target)", () => {
  it("takes the area's own default before the general one, and the kind's before the one for both", () => {
    const models = [
      firm({ id: "geral" }),
      firm({ id: "area", area_id: "a1" }),
      firm({ id: "juizado", area_id: "a1", proceeding_kind: "juizado" }),
    ];
    expect(petitionInForce(models, [], { areaId: "a1", moduleKey: null, kind: "juizado" }).model?.id).toBe("juizado");
    expect(petitionInForce(models, [], { areaId: "a1", moduleKey: null, kind: "comum" }).model?.id).toBe("area");
    expect(petitionInForce(models, [], { areaId: "a2", moduleKey: null, kind: "comum" }).model?.id).toBe("geral");
  });

  it("never gives an area of the firm's own a platform's petition", () => {
    expect(petitionInForce([], [platform({})], { areaId: "a1", moduleKey: null, kind: "juizado" })).toEqual({
      source: "none",
      model: null,
    });
  });

  it("gives a module's case the platform's petition of the module when the firm has none", () => {
    expect(
      petitionInForce([], [platform({ id: "pj", proceeding_kind: "juizado" })], {
        areaId: null,
        moduleKey: "passageiro",
        kind: "juizado",
      }),
    ).toEqual({ source: "platform", model: { id: "pj", name: "Petição da plataforma", provisional: true } });
  });

  it("leaves out a model that is not the default of its use", () => {
    expect(
      petitionInForce([firm({ is_default: false })], [], { areaId: null, moduleKey: null, kind: "comum" }).source,
    ).toBe("none");
  });
});

describe("the uses in force of the library's view", () => {
  it("says an area with no petition of the firm's as a use OneJur cannot write", () => {
    const uses = usesInForce({ firm: [], platform: [platform({})], areas: [AREA], module: null, area: null });
    expect(uses.map((use) => use.key)).toEqual(["peticao:a1", "procuracao"]);
    expect(usesWithout(uses).map((use) => use.key)).toEqual(["peticao:a1"]);
    expect(uses[1]!.lines).toEqual([{ kind: null, source: "platform", model: null }]);
  });

  it("splits a petition by the kind of lawsuit only when the kinds differ", () => {
    const one = usesInForce({ firm: [firm({ area_id: "a1" })], platform: [], areas: [AREA], module: null, area: null });
    expect(one[0]!.lines).toEqual([{ kind: null, source: "firm", model: expect.objectContaining({ id: "f" }) }]);
    const two = usesInForce({
      firm: [firm({ area_id: "a1", proceeding_kind: "juizado" })],
      platform: [],
      areas: [AREA],
      module: null,
      area: null,
    });
    expect(two[0]!.lines.map((line) => [line.kind, line.source])).toEqual([
      ["juizado", "firm"],
      ["comum", "none"],
    ]);
  });

  it("shows the module's petition, not the areas', once the module is chosen", () => {
    const uses = usesInForce({
      firm: [firm({ document: "procuracao", id: "proc" })],
      platform: [platform({})],
      areas: [AREA],
      module: { key: "passageiro", name: "Direito do Passageiro" },
      area: null,
    });
    expect(uses.map((use) => use.key)).toEqual(["peticao:passageiro", "procuracao"]);
    expect(uses[0]!.lines[0]!.source).toBe("platform");
    expect(uses[1]!.lines[0]!.model?.id).toBe("proc");
  });

  it("narrows to the area the view chose, and has one general petition for a firm with no area", () => {
    const other = { id: "a2", name: "Trabalhista" };
    expect(
      usesInForce({ firm: [], platform: [], areas: [AREA, other], module: null, area: "a2" }).map((use) => use.key),
    ).toEqual(["peticao:a2", "procuracao"]);
    expect(usesInForce({ firm: [], platform: [], areas: [], module: null, area: null })[0]!.key).toBe("peticao");
  });
});
