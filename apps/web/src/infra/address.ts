// The address of a CEP for the forms (parity ID-022; packages/fields): ViaCEP, asked from OneJur's server so the
// provider never learns who asked; ADDRESS_LOOKUP=off puts the provider in memory in its place, which knows no CEP
// and leaves every address to be typed, for a machine with no network. A lookup never stops a form.
import { onlyDigits, type AddressLookup, type PostalAddress } from "@onejur/fields";
import { FakeAddressLookup } from "@onejur/fields/fake";
import { ViaCepLookup } from "@onejur/fields/providers/viacep";

let current: AddressLookup | null = null;

function addressLookup(): AddressLookup {
  if (current) return current;
  current = process.env.ADDRESS_LOOKUP?.trim() === "off" ? new FakeAddressLookup() : new ViaCepLookup();
  return current;
}

/** The address of a CEP, or null: a malformed CEP is never sent. */
export async function lookupAddress(postalCode: string): Promise<PostalAddress | null> {
  const cep = onlyDigits(postalCode);
  if (cep.length !== 8) return null;
  return addressLookup().lookup(cep);
}

/** Only the seam tests replace the lookup; null goes back to the environment's. */
export function replaceAddressLookup(next: AddressLookup | null): void {
  current = next;
}
