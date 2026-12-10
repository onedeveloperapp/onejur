// The address of a CEP behind an interface (docs/PLANO.md rule 3): a form asks it, and a lookup that fails never
// stops the form, which then takes the address typed by hand.

export interface PostalAddress {
  /** Eight digits. */
  postalCode: string;
  street: string;
  district: string;
  city: string;
  /** The state's two letters. */
  uf: string;
}

/**
 * Every implementation answers null on any failure (a CEP that does not exist, a malformed one, the network, the
 * provider down or slow) and never throws: the person types the address instead.
 */
export interface AddressLookup {
  lookup(postalCode: string): Promise<PostalAddress | null>;
}
