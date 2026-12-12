// OneJur's word about documents in the conversation (parity AT-040): what came said back, the next asked by whose it
// is, a refused one asked again with why, and the end said when nothing is left.
import { describe, expect, it } from "vitest";
import { paperWords } from "./papers.ts";

describe("the word about documents", () => {
  it("asks the next one, by whose it is", () => {
    expect(
      paperWords({ received: null, next: { need_id: "n", name: null, kind: "identity", refused: null, whose: null } }),
    ).toBe("Agora me mande o documento de identidade, em foto ou PDF, por aqui mesmo.");
    expect(
      paperWords({
        received: null,
        next: { need_id: "n", name: null, kind: "identity", refused: null, whose: "Pedro" },
      }),
    ).toContain("o documento de identidade de Pedro");
  });

  it("says back what came, then asks the next or says it was all", () => {
    expect(
      paperWords({
        received: { name: null, kind: "identity" },
        next: { need_id: "n", name: null, kind: "address_proof", refused: null, whose: null },
      }),
    ).toBe(
      "Recebi o documento de identidade. Agora me mande o comprovante de residência, em foto ou PDF, por aqui mesmo.",
    );
    expect(paperWords({ received: { name: "RG ou CNH", kind: "identity" }, next: null })).toBe(
      "Recebi o documento RG ou CNH. Era o que faltava por enquanto. O escritório confere e avisa você por aqui.",
    );
  });

  it("asks a refused one again with why, and says nothing when there is nothing", () => {
    expect(
      paperWords({
        received: null,
        next: { need_id: "n", name: null, kind: "identity", refused: "a foto está cortada.", whose: null },
      }),
    ).toBe(
      "Não deu para usar o documento de identidade que veio antes: a foto está cortada. Mande de novo, em foto ou PDF, por aqui mesmo.",
    );
    expect(paperWords({ received: null, next: null })).toBeNull();
  });

  it("asks the ones the client may not have last, and goes on without one", () => {
    expect(
      paperWords({
        received: { name: null, kind: "address_proof" },
        next: {
          need_id: "n",
          name: "Comprovante de gastos",
          kind: "other",
          refused: null,
          whose: null,
          essential: false,
        },
      }),
    ).toBe(
      'Recebi o comprovante de residência. Se você tiver o documento Comprovante de gastos, mande também, em foto ou PDF, por aqui mesmo. Se não tiver, responda "não tenho".',
    );
    expect(paperWords({ received: null, notHave: true, next: null })).toBe(
      "Tudo bem, o caso segue sem esse documento. Era o que faltava por enquanto. O escritório confere e avisa você por aqui.",
    );
  });
});
