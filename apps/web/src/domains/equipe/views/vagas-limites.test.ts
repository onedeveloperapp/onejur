// The limits of the hiring said once (parity TR-A08): the numbers the forms and the commands take are the ones the
// columns of migration 0133 check and the purpose hiring takes, so nothing a form lets through is refused by the
// database in silence, and the commands refuse what the columns would.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applicationFields, vacancyFields } from "../commands.vagas.ts";
import { HIRING_LIMITS as L } from "./vagas-tipos.ts";

const migration = fs.readFileSync(
  path.resolve(
    __dirname,
    "..",
    "..",
    "..",
    "..",
    "..",
    "..",
    "packages",
    "db",
    "migrations",
    "0133_as_vagas_e_a_selecao.sql",
  ),
  "utf8",
);

const UUID = "00000000-0000-4000-8000-000000000001";
const vacancy = {
  id: null,
  title: "Vaga",
  bond: null,
  cost_center_id: null,
  about: "",
  criteria: [],
  interviewers: [],
};

describe("the limits of the hiring", () => {
  it("are the columns' own", () => {
    expect(migration).toContain(`char_length(title) between ${L.title.min} and ${L.title.max}`);
    expect(migration).toContain(`char_length(about) between 1 and ${L.about.max}`);
    expect(migration).toContain(`char_length(text) between ${L.criterion.min} and ${L.criterion.max}`);
    expect(migration).toContain(`position between 1 and ${L.criteria.max}`);
    expect(migration).toContain(`char_length(name) between ${L.name.min} and ${L.name.max}`);
    expect(migration).toContain(`char_length(email) <= ${L.email.max}`);
    expect(migration).toContain(`phone ~ '^[0-9]{${L.phone.min},${L.phone.max}}$'`);
    expect(migration).toContain(`char_length(body) between ${L.comment.min} and ${L.comment.max}`);
    expect(migration).toContain(`char_length(corrected_reason) between ${L.reason.min} and ${L.reason.max}`);
    expect(migration).toContain(`char_length(bank_text) between ${L.bankText.min} and ${L.bankText.max}`);
    expect(migration).toContain(`('hiring', false, ${L.fileBytes.max},`);
  });

  it("and the commands refuse what the columns would", () => {
    expect(vacancyFields.safeParse({ ...vacancy, title: "x".repeat(L.title.max) }).success).toBe(true);
    expect(vacancyFields.safeParse({ ...vacancy, title: "x".repeat(L.title.max + 1) }).success).toBe(false);
    expect(vacancyFields.safeParse({ ...vacancy, about: "x".repeat(L.about.max + 1) }).success).toBe(false);
    expect(vacancyFields.safeParse({ ...vacancy, criteria: ["x".repeat(L.criterion.max + 1)] }).success).toBe(false);
    expect(vacancyFields.safeParse({ ...vacancy, criteria: Array(L.criteria.max + 1).fill("OAB ativa") }).success).toBe(
      false,
    );
    const person = { name: "Pessoa Teste", email: "pessoa@exemplo.test", phone: "(62) 99999-0001", bank: false };
    expect(applicationFields.safeParse({ ...person, bank_text: "", file: UUID }).success).toBe(true);
    expect(
      applicationFields.safeParse({ ...person, name: "x".repeat(L.name.max + 1), bank_text: "", file: UUID }).success,
    ).toBe(false);
    expect(
      applicationFields.safeParse({ ...person, bank_text: "x".repeat(L.bankText.max + 1), file: UUID }).success,
    ).toBe(false);
  });
});
