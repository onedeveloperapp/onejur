// The provider in memory that stands in for ViaCEP in the tests, the walks and a machine with no network: it knows the
// CEPs it was given and answers null for every other, as the real one does for a CEP that does not exist.
import { onlyDigits } from "./index.ts";
import type { AddressLookup, PostalAddress } from "./types.ts";

export class FakeAddressLookup implements AddressLookup {
  private readonly known = new Map<string, PostalAddress>();
  readonly asked: string[] = [];

  constructor(addresses: PostalAddress[] = []) {
    for (const address of addresses) this.known.set(address.postalCode, address);
  }

  async lookup(postalCode: string): Promise<PostalAddress | null> {
    const cep = onlyDigits(postalCode);
    this.asked.push(cep);
    if (cep.length !== 8) return null;
    return this.known.get(cep) ?? null;
  }
}
