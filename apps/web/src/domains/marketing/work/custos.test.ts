import { describe, expect, it } from "vitest";
import { costChannelInput, costChannelMessage, costChannelOf } from "./custos.ts";

describe("what the AI reads of a cost of marketing", () => {
  it("takes out what identifies a person and cuts what is long", () => {
    const input = costChannelInput({
      payee: "  Carlos\nExemplo Teste  ",
      description: `Posts, contato carlos@exemplo.com.br, CPF 529.982.247-25 ${"x".repeat(400)}`,
    });
    expect(input.quem_cobrou).toBe("Carlos Exemplo Teste");
    expect(input.descricao).not.toContain("carlos@exemplo.com.br");
    expect(input.descricao).not.toContain("529.982.247-25");
    expect(input.descricao!.length).toBeLessThanOrEqual(300);
    expect(costChannelInput({ payee: " ", description: null })).toEqual({ quem_cobrou: null, descricao: null });
  });

  it("asks with who charged and the description, saying what is not there", () => {
    expect(costChannelMessage({ quem_cobrou: "Gráfica Exemplo", descricao: null })).toBe(
      "Quem cobrou: Gráfica Exemplo.\nDescrição da conta: não dita.\nDiga o canal e o motivo, com o objeto pedido.",
    );
  });
});

describe("the AI's answer", () => {
  it("is read as one of the three channels, with its reason", () => {
    expect(costChannelOf({ canal: "anuncio", motivo: " Fala de impulsionar posts. " })).toEqual({
      channel: "ads",
      reason: "Fala de impulsionar posts.",
    });
    expect(costChannelOf({ canal: "procura_direta", motivo: "" })).toEqual({ channel: "organic", reason: null });
    expect(costChannelOf({ canal: "geral" })).toEqual({ channel: "general", reason: null });
  });

  it("is nothing when it names no channel of the three", () => {
    expect(costChannelOf({ canal: "indicacao", motivo: "Comissão" })).toBeNull();
    expect(costChannelOf(null)).toBeNull();
    expect(costChannelOf([])).toBeNull();
  });
});
