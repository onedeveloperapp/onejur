import { strict as assert } from "node:assert";
import { test } from "node:test";
import { checkRegister, planDecisions } from "./check-temporario.mjs";

const decisions = new Set(["D2", "D11"]);
const exists = (path) => path !== "apps/web/sumiu.ts";

function entry(overrides = {}) {
  return {
    id: "email-em-memoria",
    what: "O e-mail vai ao dublê em memória.",
    owner: "usuario",
    decision: "D11",
    ends_when: "A chave do Resend está no ambiente.",
    review_on: "2026-12-23",
    leaves_with: { paths: ["apps/web/src/infra/email.ts"], notes: "O dublê fica nos testes." },
    ...overrides,
  };
}

function check(entries, today = "2026-12-09") {
  return checkRegister({ about: "O que é provisório.", entries }, { today, exists, decisions });
}

test("a well-formed register before its review dates passes with no warning", () => {
  assert.deepEqual(check([entry()]), { errors: [], warnings: [] });
});

test("a review date that has passed is a warning, never an error: an owner's wait does not stop a session", () => {
  const { errors, warnings } = check([entry()], "2027-01-05");
  assert.deepEqual(errors, []);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /email-em-memoria: a data de rever \(2026-12-23\) passou/u);
  assert.match(warnings[0], /usuario, D11/u);
});

test("the review day itself is not late", () => {
  assert.deepEqual(check([entry()], "2026-12-23").warnings, []);
});

test("a path that no longer exists fails: who removes the provisional removes its entry in the same commit", () => {
  const { errors } = check([entry({ leaves_with: { paths: ["apps/web/sumiu.ts"] } })]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /apps\/web\/sumiu\.ts não existe mais/u);
});

test("a decision the plan does not have fails", () => {
  assert.match(check([entry({ decision: "D999" })]).errors[0], /D999 não está na tabela/u);
});

test("each missing or malformed field fails, and so does an unknown one", () => {
  const { errors } = check([
    {
      id: "Sem Hifen",
      owner: "operador",
      review_on: "2026-02-30",
      leaves_with: { paths: [], extra: true },
      surprise: 1,
    },
  ]);
  for (const expected of [
    /campo desconhecido surprise/u,
    /o id é palavras em minúsculas/u,
    /falta o que é/u,
    /owner é dono, usuario ou sessao/u,
    /falta a condição de fim/u,
    /review_on é uma data/u,
    /leaves_with\.extra é desconhecido/u,
    /leaves_with\.paths lista ao menos um caminho/u,
  ]) {
    assert.ok(
      errors.some((error) => expected.test(error)),
      `${expected} not in ${JSON.stringify(errors)}`,
    );
  }
});

test("a repeated id fails", () => {
  assert.match(check([entry(), entry()]).errors[0], /o id se repete/u);
});

test("a path outside the repository's relative form fails before it is looked up", () => {
  for (const path of ["/etc/passwd", "../fora.txt", "apps\\web\\x.ts"]) {
    assert.match(check([entry({ leaves_with: { paths: [path] } })]).errors[0], /relativo à raiz/u);
  }
});

test("a register without entries or without its about fails", () => {
  assert.deepEqual(checkRegister({}, { today: "2026-12-09", exists, decisions }).errors, ["falta a lista entries."]);
  assert.match(checkRegister({ entries: [] }, { today: "2026-12-09", exists, decisions }).errors[0], /falta o about/u);
});

test("the plan's decisions are the ids of its table's rows", () => {
  const plan = "| Id | Decisão |\n|---|---|\n| D1 | uma |\n| D12 | outra |\ntexto que cita D7 sem ser linha\n";
  assert.deepEqual([...planDecisions(plan)], ["D1", "D12"]);
});
