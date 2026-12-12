import { describe, expect, it } from "vitest";
import { checkStep, readValue, type CheckPerson } from "./data-check.ts";

const maria: CheckPerson = {
  id: "p",
  full_name: "Maria da Silva Teste",
  cpf: "12345678909",
  birth_date: "1990-03-14",
  nationality: null,
  marital_status: null,
  profession: null,
  street: "Rua das Flores",
  address_number: "10",
  complement: null,
  district: "Centro",
  city: "Goiânia",
  uf: "GO",
  postal_code: "74000000",
  checked: false,
  minor: false,
};

describe("the check of a client's data in the conversation", () => {
  it("begins with what was read, to confirm or correct", () => {
    const begun = checkStep(maria, null, null);
    expect(begun?.step).toEqual({ step: "dados" });
    expect(begun?.reply).toContain("123.456.789-09");
    expect(begun?.reply).toContain("14/03/1990");
    expect(begun?.reply).toContain("CEP 74000-000");
    expect(begun?.reply).toContain("1. ");
  });

  it("waits while the client said nothing", () => {
    expect(checkStep(maria, { step: "dados" }, null)).toBeNull();
  });

  it("asks one at a time what no document gives, then ends", () => {
    const first = checkStep(maria, { step: "dados" }, "1");
    expect(first?.step).toEqual({ step: "nacionalidade" });
    const second = checkStep(maria, { step: "nacionalidade" }, "brasileira");
    expect(second).toMatchObject({ step: { step: "estado_civil" }, person: { nationality: "brasileira" } });
    const third = checkStep({ ...maria, nationality: "brasileira" }, { step: "estado_civil" }, "Casada");
    expect(third).toMatchObject({ step: { step: "profissao" }, person: { marital_status: "casado(a)" } });
    const end = checkStep(
      { ...maria, nationality: "brasileira", marital_status: "casado(a)" },
      { step: "profissao" },
      "Professora",
    );
    expect(end).toMatchObject({ step: null, checked: true, person: { profession: "professora" } });
  });

  it("corrects a field, checked as the record checks it", () => {
    expect(checkStep(maria, { step: "dados" }, "2")?.step).toEqual({ step: "campo" });
    expect(checkStep(maria, { step: "campo" }, "cpf")?.step).toEqual({ step: "valor", field: "cpf" });
    expect(checkStep(maria, { step: "valor", field: "cpf" }, "111.111.111-11")?.step).toEqual({
      step: "valor",
      field: "cpf",
    });
    const fixed = checkStep(maria, { step: "valor", field: "cpf" }, "529.982.247-25");
    expect(fixed).toMatchObject({ step: { step: "dados" }, person: { cpf: "52998224725" } });
    expect(fixed?.reply).toContain("529.982.247-25");
  });

  it("passes the address to a person", () => {
    expect(checkStep(maria, { step: "campo" }, "4")).toMatchObject({ step: null, call_team: expect.any(String) });
  });

  it("asks again what it did not understand", () => {
    expect(checkStep(maria, { step: "dados" }, "talvez")?.step).toEqual({ step: "dados" });
  });

  it("reads a date and a full name", () => {
    expect(readValue("birth_date", "5/7/1985")).toEqual({ value: "1985-07-05" });
    expect(readValue("birth_date", "31/02/1985")).toHaveProperty("why");
    expect(readValue("full_name", "Maria")).toHaveProperty("why");
    expect(readValue("full_name", " Maria  Souza ")).toEqual({ value: "Maria Souza" });
  });

  it("asks a minor nothing more", () => {
    expect(checkStep({ ...maria, minor: true }, { step: "dados" }, "1")).toMatchObject({ step: null, checked: true });
  });

  it("asks for the authorization of the firm's broadcasts at the end, where the platform asks it", () => {
    const done = { ...maria, nationality: "brasileira", marital_status: "casado(a)" };
    const end = checkStep(done, { step: "profissao" }, "Professora", true);
    expect(end?.step).toMatchObject({ step: "autoriza" });
    expect(end?.checked).toBe(true);
    expect(end?.reply).toContain("Os seus dados estão completos");
    expect(end?.reply).toContain("SAIR");
    const question = (end?.step as { question: string }).question;
    expect(checkStep(done, { step: "autoriza", question }, "1")).toMatchObject({
      step: null,
      authorization: { answer: "yes", question },
    });
    expect(checkStep(done, { step: "autoriza", question }, "não quero")).toMatchObject({
      authorization: { answer: "no" },
    });
    expect(checkStep(done, { step: "autoriza", question }, "talvez")?.step).toEqual({ step: "autoriza", question });
    expect(checkStep({ ...done, minor: true }, { step: "profissao" }, "Estudante", true)?.step).toBeNull();
  });
});
