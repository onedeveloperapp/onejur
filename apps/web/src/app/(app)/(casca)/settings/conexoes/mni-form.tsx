"use client";

// The firm's credential for a court's channel (D53): what the court gave, the id and password or the firm's e-CNPJ A1
// with its password, chosen by a card and sent together. Nothing typed is kept in the browser after it is sealed: the
// form clears once the server sealed it, and a refusal is said beside the button with what was typed kept.
import { useState } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { ChoiceCard } from "../../../../../ui/choice-card.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { useKeptForm } from "../../../../../ui/kept-form.ts";
import { giveMniAction, type MniState } from "./actions.ts";

export interface MniWords {
  kindLegend: string;
  password: string;
  passwordLine: string;
  certificate: string;
  certificateLine: string;
  manifestante: string;
  manifestanteHint: string;
  senha: string;
  pfx: string;
  pfxPassword: string;
  note: string;
  save: string;
  saving: string;
  saved: string;
  failed: string;
  errors: Record<string, string>;
}

const FRESH: MniState = { code: null, saved: false };

export function MniForm({ court, words }: { court: string; words: MniWords }) {
  const [kind, setKind] = useState<"password" | "certificate">("password");
  const { state, pending, form } = useKeptForm(giveMniAction.bind(null, court), FRESH, (s) => s.saved);
  const id = (name: string) => `mni-${court.toLowerCase()}-${name}`;
  const settled = pending === false;
  const refused = settled && state.code ? (words.errors[state.code] ?? words.failed) : null;
  const sealed = settled && state.saved;
  return (
    <form {...form} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="text-text-primary mb-2 text-sm font-semibold">{words.kindLegend}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <ChoiceCard
            name="kind"
            value="password"
            title={words.password}
            line={words.passwordLine}
            checked={kind === "password"}
            onChange={() => setKind("password")}
          />
          <ChoiceCard
            name="kind"
            value="certificate"
            title={words.certificate}
            line={words.certificateLine}
            checked={kind === "certificate"}
            onChange={() => setKind("certificate")}
          />
        </div>
      </fieldset>
      {kind === "password" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id={id("manifestante")}
            name="manifestante"
            label={words.manifestante}
            hint={words.manifestanteHint}
            autoComplete="off"
            maxLength={120}
            required
          />
          <Field
            id={id("senha")}
            name="senha"
            type="password"
            label={words.senha}
            autoComplete="new-password"
            maxLength={200}
            required
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id={id("pfx")}
            name="pfx"
            type="file"
            accept=".pfx,.p12,application/x-pkcs12"
            label={words.pfx}
            className="[&_input]:py-2"
            required
          />
          <Field
            id={id("pfx-senha")}
            name="senha"
            type="password"
            label={words.pfxPassword}
            autoComplete="new-password"
            maxLength={200}
            required
          />
        </div>
      )}
      <p className="text-text-muted m-0 text-xs">{words.note}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        {refused ? (
          <p role="alert" className="text-text-primary flex items-center gap-1.5 text-sm">
            <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
            {refused}
          </p>
        ) : sealed ? (
          <span role="status" className="text-text-muted text-sm">
            {words.saved}
          </span>
        ) : null}
      </div>
    </form>
  );
}
