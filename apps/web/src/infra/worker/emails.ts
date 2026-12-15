// Every e-mail a notice can write, gathered from each domain's work/emails.ts. Apart from the registry of kinds, so a
// handler that sends reads it without an import cycle.
import { emails as agenda } from "../../domains/agenda/work/emails.ts";
import { emails as escritorio } from "../../domains/escritorio/work/emails.ts";
import { emails as gestao } from "../../domains/gestao/work/emails.ts";
import { emails as identidade } from "../../domains/identidade/work/emails.ts";
import { emails as plataforma } from "../../domains/plataforma/work/emails.ts";
import { emails as site } from "../../domains/site/work/emails.ts";
import type { EmailRenderer } from "../notices.ts";

const domains: readonly Record<string, EmailRenderer>[] = [agenda, escritorio, gestao, identidade, plataforma, site];

/** The renderer of each kind of notice; a kind two domains render is an error. */
export function emailRenderers(): Record<string, EmailRenderer> {
  const out: Record<string, EmailRenderer> = {};
  for (const emails of domains) {
    for (const [kind, render] of Object.entries(emails)) {
      if (out[kind]) throw new Error(`The notice ${kind} has two renderers.`);
      out[kind] = render;
    }
  }
  return out;
}
