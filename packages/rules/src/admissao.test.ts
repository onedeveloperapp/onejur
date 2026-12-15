import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ADMISSION_TASK, admissionReadingOf } from "./admissao.ts";
import { isTeamBond, PAY_WAY, PAYROLL_BONDS, TEAM_BONDS } from "./vinculo.ts";

const today = "2026-12-15";

describe("the document of an admission, read by OneJur", () => {
  it("reads it by its task", () => {
    assert.equal(ADMISSION_TASK, "equipe.admissao.leitura");
  });

  it("keeps the name, the CPF, the day, the title and the bond, as far as the form's checks hold", () => {
    assert.deepEqual(
      admissionReadingOf(
        {
          e_documento_de_admissao: true,
          nome: " Bruna   Teste Souza ",
          cpf: "123.456.789-09",
          data_admissao: "2027-01-04",
          cargo: "Recepcionista",
          vinculo: "empregado",
          observacoes: "Confira o dia — está à mão!",
        },
        today,
      ),
      {
        isAdmission: true,
        name: "Bruna Teste Souza",
        cpf: "12345678909",
        admittedOn: "2027-01-04",
        jobTitle: "Recepcionista",
        bond: "empregado",
        note: "Confira o dia, está à mão.",
      },
    );
  });

  it("leaves out a CPF that does not check, a day that is none or too far, and a bond it does not know", () => {
    const read = admissionReadingOf(
      {
        e_documento_de_admissao: true,
        nome: "A",
        cpf: "111.111.111-11",
        data_admissao: "2029-01-01",
        vinculo: "chefe",
      },
      today,
    );
    assert.equal(read.name, "");
    assert.equal(read.cpf, "");
    assert.equal(read.admittedOn, "");
    assert.equal(read.bond, "");
    assert.equal(admissionReadingOf({ data_admissao: "2026-02-30" }, today).admittedOn, "");
    assert.equal(admissionReadingOf({ data_admissao: "1949-12-31" }, today).admittedOn, "");
  });

  it("never keeps what the task does not ask, such as a salary", () => {
    const read = admissionReadingOf({ e_documento_de_admissao: true, nome: "Caio Teste", salario: 500000 }, today);
    assert.equal(Object.keys(read).includes("salario"), false);
    assert.equal(JSON.stringify(read).includes("500000"), false);
  });

  it("reads nothing of an answer of another shape", () => {
    assert.equal(admissionReadingOf(null, today).isAdmission, false);
  });
});

describe("the bond says where the pay goes", () => {
  it("partners and associates by their share, employees and interns by the payroll, providers by the bills", () => {
    assert.deepEqual([...TEAM_BONDS], ["socio", "associado", "empregado", "estagiario", "prestador"]);
    assert.equal(PAY_WAY.socio, "share");
    assert.equal(PAY_WAY.associado, "share");
    assert.equal(PAY_WAY.empregado, "payroll");
    assert.equal(PAY_WAY.estagiario, "payroll");
    assert.equal(PAY_WAY.prestador, "bills");
    assert.deepEqual([...PAYROLL_BONDS], ["empregado", "estagiario"]);
    assert.equal(isTeamBond("prestador"), true);
    assert.equal(isTeamBond("gerente"), false);
  });
});
