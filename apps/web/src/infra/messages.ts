// The words of a key the database names (docs/PLANO.md 4.6): an attention's or a notice's message_key is
// "<domain>.<key>" in that domain's catalog, filled on the server with the row's values (ids and numbers). A key no
// catalog has, or a value the text asks and the row lacks, answers null, and the screen says it in general words: a
// "{name}" never reaches a person. Each domain with a catalog is listed here (the one file the lint lets read a
// domain's catalog), and a test holds the list to the catalogs that exist.
import agenda from "../domains/agenda/messages.pt-BR.json" with { type: "json" };
import atendimento from "../domains/atendimento/messages.pt-BR.json" with { type: "json" };
import biblioteca from "../domains/biblioteca/messages.pt-BR.json" with { type: "json" };
import casos from "../domains/casos/messages.pt-BR.json" with { type: "json" };
import copias from "../domains/copias/messages.pt-BR.json" with { type: "json" };
import equipe from "../domains/equipe/messages.pt-BR.json" with { type: "json" };
import escritorio from "../domains/escritorio/messages.pt-BR.json" with { type: "json" };
import financeiro from "../domains/financeiro/messages.pt-BR.json" with { type: "json" };
import gestao from "../domains/gestao/messages.pt-BR.json" with { type: "json" };
import ia from "../domains/ia/messages.pt-BR.json" with { type: "json" };
import identidade from "../domains/identidade/messages.pt-BR.json" with { type: "json" };
import marketing from "../domains/marketing/messages.pt-BR.json" with { type: "json" };
import operador from "../domains/operador/messages.pt-BR.json" with { type: "json" };
import plataforma from "../domains/plataforma/messages.pt-BR.json" with { type: "json" };
import site from "../domains/site/messages.pt-BR.json" with { type: "json" };
import tarefas from "../domains/tarefas/messages.pt-BR.json" with { type: "json" };
import trabalho from "../domains/trabalho/messages.pt-BR.json" with { type: "json" };
import tribunais from "../domains/tribunais/messages.pt-BR.json" with { type: "json" };
import { LOCALE, type Locale } from "@onejur/content";
import { fill } from "./catalog.ts";

type Catalogs = Readonly<Record<string, Readonly<Record<string, string>>>>;

/** Each language's catalogs (parity SP-048): a second language is a new entry here, which the compiler asks for. */
const BY_LOCALE: Readonly<Record<Locale, Catalogs>> = {
  "pt-BR": {
    agenda,
    atendimento,
    biblioteca,
    casos,
    copias,
    equipe,
    escritorio,
    financeiro,
    gestao,
    ia,
    identidade,
    marketing,
    operador,
    plataforma,
    site,
    tarefas,
    trabalho,
    tribunais,
  },
};
const CATALOGS = BY_LOCALE[LOCALE];

export const CATALOG_DOMAINS = Object.keys(CATALOGS);

export function message(key: string, values: Readonly<Record<string, unknown>> = {}): string | null {
  const dot = key.indexOf(".");
  const text = dot > 0 ? CATALOGS[key.slice(0, dot)]?.[key.slice(dot + 1)] : undefined;
  if (text === undefined) return null;
  const plain: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(values)) {
    if (typeof value === "string" || typeof value === "number") plain[name] = value;
  }
  try {
    return fill(text, plain);
  } catch {
    return null;
  }
}
