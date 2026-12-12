// A text of a domain's catalog (messages.pt-BR.json) with its values in place: {brand} is the product's name (E16),
// and every other {name} is a value the caller gives. A value missing from the call is an error, never a "{name}"
// left in what a person reads. The firm's name is read once in its sentence (@onejur/rules/firm-name).
import { withBrand } from "@onejur/content";
import { firmInSentence } from "@onejur/rules/firm-name";

export function fill(text: string, values: Readonly<Record<string, string | number>> = {}): string {
  return firmInSentence(
    withBrand(text).replace(/\{([a-z][a-zA-Z0-9]*)\}/gu, (_match, name: string) => {
      const value = values[name];
      if (value === undefined) throw new Error(`catalog_value_missing:${name}`);
      return String(value);
    }),
  );
}
