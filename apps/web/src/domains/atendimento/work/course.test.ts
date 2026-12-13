import { describe, expect, it } from "vitest";
import { casesForModel, type TurnCase } from "./turn.ts";

const link: NonNullable<TurnCase["link"]> = {
  case: { stage: "filed" },
  needs: [{ state: "accepted" }],
  signatures: [{ state: "signed" }],
  account: {
    asked: true,
    questions: [],
    sent: 1,
    transcribing: 0,
    order: { state: "ready", answer: "confirmed", chronology: "1. Fato." },
  },
  lawyer: "Helena Prado",
  lawsuits: [
    {
      cnj: "00001234820998090051",
      court_name: "Tribunal de Justiça de Goiás",
      comarca: "Goiânia",
      unit: "3º Juizado Especial Cível",
      class_name: null,
      filed_on: "2099-02-10",
    },
  ],
};

describe('"Como está o meu processo?" (AT-031)', () => {
  it("gives the registered number what the link shows, in its words", () => {
    const [c] = casesForModel([
      { numero: 7, area: "Consumidor", etapa: "filed", link_enviado: true, cadastrado: true, link },
    ]);
    const shown = c?.o_que_o_link_mostra as { etapa: string; advogado: string; processos: Record<string, unknown>[] };
    expect(shown.etapa).toBe("O escritório recebeu a assinatura e segue com o caso.");
    expect(shown.advogado).toBe("Helena Prado");
    expect(shown.processos[0]).toMatchObject({
      numero: "0000123-48.2099.8.09.0051",
      tribunal: "Tribunal de Justiça de Goiás",
      comarca: "Goiânia",
      distribuido_em: "10/02/2099",
    });
  });

  it("never tells another number how the case is", () => {
    const [c] = casesForModel([
      { numero: 7, area: null, etapa: "filed", link_enviado: true, cadastrado: false, link: null },
    ]);
    expect(c).not.toHaveProperty("o_que_o_link_mostra");
  });

  it("never passes the link's addresses", () => {
    const [c] = casesForModel([
      {
        numero: 7,
        area: null,
        etapa: "signature",
        link_enviado: true,
        cadastrado: true,
        link: { ...link, signatures: [{ state: "open", url: "https://assinar.example/x" } as { state: string }] },
      },
    ]);
    expect(JSON.stringify(c)).not.toContain("https://");
  });
});
