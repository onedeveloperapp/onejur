import { describe, expect, it } from "vitest";
import { inForce, lostAgainstInForce, readTaskPage, schemaLost } from "./ai-task.ts";

const object = (required: string[], properties: Record<string, unknown>) => ({ type: "object", required, properties });

describe("a task's texts", () => {
  it("says what a schema lost as the database does", () => {
    const a = { type: "string" };
    expect(schemaLost(object(["a"], { a }), object(["a", "b"], { a, b: { type: "integer" } }))).toEqual([]);
    expect(schemaLost(object(["a", "b"], { a, b: a }), object(["a"], { a, b: a }))).toEqual(["b"]);
    expect(schemaLost(object(["a"], { a }), object(["a"], { a: { type: "integer" } }))).toEqual(["a"]);
    expect(
      schemaLost(
        object(["d"], { d: object(["cpf", "nome"], { cpf: a, nome: a }) }),
        object(["d"], { d: object(["nome"], { nome: a }) }),
      ),
    ).toEqual(["d.cpf"]);
    expect(
      schemaLost(
        object(["t"], { t: { type: "array", items: object(["voo"], { voo: a }) } }),
        object(["t"], { t: { type: "array", items: object([], { voo: a }) } }),
      ),
    ).toEqual(["t[].voo"]);
    const yesNo = { type: "string", enum: ["sim", "nao"] };
    expect(schemaLost(object(["s"], { s: yesNo }), object(["s"], { s: { type: "string", enum: ["sim"] } }))).toEqual(
      [],
    );
    expect(
      schemaLost(object(["s"], { s: yesNo }), object(["s"], { s: { type: "string", enum: ["sim", "nao", "x"] } })),
    ).toEqual(["s"]);
  });

  it("reads the page and finds the texts in force", () => {
    const page = readTaskPage({
      key: "caso.relato.cronologia",
      ceiling: "nonsense",
      keys: { anthropic: true, gemini: null },
      versions: [
        { id: "1", module: null, version: 2, active: true, output_schema: object(["a"], { a: { type: "string" } }) },
        { id: "2", module: null, version: 1, active: false },
        {
          id: "3",
          module: "passageiro",
          version: 1,
          active: true,
          output_schema: object(["b"], { b: { type: "string" } }),
        },
      ],
    });
    expect(page.ceiling).toBe("autonomous");
    expect(page.keys).toEqual({ anthropic: true, gemini: null });
    expect(inForce(page, null)?.id).toBe("1");
    expect(inForce(page, "passageiro")?.id).toBe("3");
    expect(lostAgainstInForce(page, object([], {}))).toEqual(["a", "b"]);
  });
});
