// ViaCEP (https://viacep.com.br, read on 2026-12-10): free, with no key. GET /ws/{8 digits}/json/ answers the address,
// or {"erro": true} (as a string "true" in some answers) for a CEP that does not exist, and 400 for a malformed one.
// Asked from OneJur's server, never from the person's browser, so the provider never learns who asked.
import { onlyDigits } from "../index.ts";
import type { AddressLookup, PostalAddress } from "../types.ts";

interface ViaCepAnswer {
  erro?: boolean | string;
  cep?: string;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
}

export class ViaCepLookup implements AddressLookup {
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 3000;
  }

  async lookup(postalCode: string): Promise<PostalAddress | null> {
    const cep = onlyDigits(postalCode);
    if (cep.length !== 8) return null;
    try {
      const response = await this.fetchImpl(`https://viacep.com.br/ws/${cep}/json/`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!response.ok) return null;
      const data = (await response.json()) as ViaCepAnswer;
      if (data.erro === true || data.erro === "true" || !data.localidade || !data.uf) return null;
      return {
        postalCode: onlyDigits(data.cep ?? cep),
        street: data.logradouro ?? "",
        district: data.bairro ?? "",
        city: data.localidade,
        uf: data.uf,
      };
    } catch {
      return null;
    }
  }
}
