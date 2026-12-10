// The words of the platform's screens, from its catalog, said on the server.
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

export type PlataformaKey = keyof typeof messages;

export function t(key: PlataformaKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}
