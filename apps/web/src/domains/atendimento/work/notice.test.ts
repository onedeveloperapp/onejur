// The words of the process notices (parity AT-058): in the firm's name, never the platform's, filled from the case's
// record, each with SAIR at its end.
import { describe, expect, it } from "vitest";
import { noticeBody } from "./notice.ts";

const item = (kind: string, params: Record<string, unknown>) => ({
  kind,
  occurrence: "x",
  person_id: "00000000-0000-0000-0000-000000000000",
  first_name: "Maria",
  params,
});

describe("the process notices", () => {
  it("say a refused document with its reason, in the firm's name, with SAIR", () => {
    const body = noticeBody(
      "Silva Advogados",
      item("notice.document_refused", { document: null, document_kind: "identity", reason: "a foto está cortada." }),
    );
    expect(body).toContain("Olá, Maria. Este é um aviso de Silva Advogados");
    expect(body).toContain("Não foi possível usar o documento de identidade que você mandou: a foto está cortada.");
    expect(body).toMatch(/responda SAIR\.$/u);
    expect(body).not.toMatch(/OneJur/iu);
  });

  it("name a document by its own name in the case", () => {
    expect(noticeBody("Escritório", item("notice.document_again", { document: "RG ou CNH" }))).toContain(
      "Ainda falta o documento RG ou CNH",
    );
  });

  it("say what comes after every document is in, by the stage", () => {
    expect(noticeBody("Escritório", item("notice.case_received", { stage: "signature" }))).toContain(
      "Agora falta assinar os papéis",
    );
    expect(noticeBody("Escritório", item("notice.case_received", { stage: "intake" }))).toContain(
      "O escritório segue com o caso",
    );
  });

  it("count the questions, and know no kind it was not given", () => {
    expect(noticeBody("Escritório", item("notice.case_questions", { count: 1 }))).toContain("falta uma resposta");
    expect(noticeBody("Escritório", item("notice.case_questions", { count: 3 }))).toContain("faltam algumas respostas");
    expect(noticeBody("Escritório", item("notice.piece_facts", {}))).toContain("Os fatos da sua ação estão prontos");
    expect(noticeBody("Escritório", item("notice.piece_facts_again", {}))).toContain("ainda esperam você conferir");
    expect(noticeBody("Escritório", item("notice.other", {}))).toBeNull();
  });

  it("thank the client after the money with the referral ask, offering nothing in exchange (MK-034)", () => {
    const body = noticeBody("Silva Advogados", item("notice.referral_ask", {}));
    expect(body).toMatch(/^Olá, Maria\. Silva Advogados agradece a sua confiança/u);
    expect(body).toContain("pedir que diga que foi indicado por você");
    expect(body).toContain("O escritório não oferece nada em troca de uma indicação.");
    expect(body).not.toContain("Este é um aviso");
    expect(body).toMatch(/responda SAIR\.$/u);
    expect(body).not.toMatch(/OneJur|voo|passageiro/iu);
  });
});
