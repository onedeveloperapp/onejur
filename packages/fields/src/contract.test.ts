import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FakeAddressLookup } from "./fake.ts";
import { ViaCepLookup } from "./providers/viacep.ts";
import type { AddressLookup, PostalAddress } from "./types.ts";

// A public place, not a person: the CEP of the Avenida Paulista's first block.
const PAULISTA: PostalAddress = {
  postalCode: "01310100",
  street: "Avenida Paulista",
  district: "Bela Vista",
  city: "São Paulo",
  uf: "SP",
};

// ---------- ViaCEP as its page describes it and as it answered (read on 2026-12-10) ----------

type Answer = { status: number; body: unknown } | "network" | "timeout";

function viaCepServer(answers: Answer[]) {
  const asked: string[] = [];
  const fetchImpl = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    asked.push(String(input));
    const answer = answers.shift() ?? { status: 500, body: {} };
    if (answer === "network") throw new TypeError("fetch failed");
    if (answer === "timeout") {
      await new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("timed out", "TimeoutError")));
      });
    }
    const { status, body } = answer as { status: number; body: unknown };
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { fetchImpl, asked };
}

const RECORDED_PAULISTA = {
  cep: "01310-100",
  logradouro: "Avenida Paulista",
  complemento: "de 612 a 1510 - lado par",
  unidade: "",
  bairro: "Bela Vista",
  localidade: "São Paulo",
  uf: "SP",
  estado: "São Paulo",
  regiao: "Sudeste",
  ibge: "3550308",
  gia: "1004",
  ddd: "11",
  siafi: "7107",
};

/** What every implementation keeps, given a provider that knows the Paulista and nothing else. */
function contract(name: string, make: () => AddressLookup) {
  describe(`${name} keeps the contract of an address lookup`, () => {
    it("answers the address of a CEP it knows, typed with or without its dash", async () => {
      assert.deepEqual(await make().lookup("01310-100"), PAULISTA);
    });
    it("answers null for a CEP that does not exist", async () => {
      assert.equal(await make().lookup("00000000"), null);
    });
    it("answers null for a malformed CEP without asking anybody", async () => {
      assert.equal(await make().lookup("0131"), null);
    });
  });
}

contract("the provider in memory", () => new FakeAddressLookup([PAULISTA]));
// The recorded answers by the CEP asked: the Paulista, and {"erro": "true"} for any other, as ViaCEP answers.
contract("ViaCEP", () => {
  const fetchImpl = (async (input: Parameters<typeof fetch>[0]) => {
    const body = String(input).includes("/01310100/") ? RECORDED_PAULISTA : { erro: "true" };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return new ViaCepLookup({ fetchImpl });
});

describe("ViaCEP never stops a form", () => {
  it("asks from the server with the eight digits", async () => {
    const server = viaCepServer([{ status: 200, body: RECORDED_PAULISTA }]);
    await new ViaCepLookup({ fetchImpl: server.fetchImpl }).lookup("01310-100");
    assert.deepEqual(server.asked, ["https://viacep.com.br/ws/01310100/json/"]);
  });
  it("answers null for a 400, a network failure and a slow provider", async () => {
    for (const answer of [{ status: 400, body: {} }, "network", "timeout"] as Answer[]) {
      const server = viaCepServer([answer]);
      assert.equal(await new ViaCepLookup({ fetchImpl: server.fetchImpl, timeoutMs: 50 }).lookup("01310100"), null);
    }
  });
  it("answers null for an answer with no city", async () => {
    const server = viaCepServer([{ status: 200, body: { cep: "01310-100", logradouro: "Avenida Paulista" } }]);
    assert.equal(await new ViaCepLookup({ fetchImpl: server.fetchImpl }).lookup("01310100"), null);
  });
});
