"use client";

// A court's channel for machines, the MNI (D53; parity TB-009), as the operator keeps it: the production address, the
// homologation's (the only one a run outside production reaches), its version, whether it is open to the firms,
// homologated and behind the server's fixed address, the court's codes as JSON and a note, saved together. A refusal
// is said beside the button, in place, and what was typed stays.
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { useKeptForm } from "../../../../ui/kept-form.ts";
import { Switch } from "../../../../ui/switch.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import { saveChannelAction, type ChannelState } from "./actions.ts";

export interface ChannelWords {
  endpoint: string;
  homologation: string;
  homologationHint: string;
  version: string;
  enabled: string;
  enabledHint: string;
  confirmed: string;
  fixedIp: string;
  codes: string;
  codesHint: string;
  note: string;
  save: string;
  saving: string;
  saved: string;
  failed: string;
  errors: Record<string, string>;
}

const FRESH: ChannelState = { code: null, saved: false };

export function ChannelForm({
  court,
  system,
  endpoint,
  homologation,
  version,
  enabled,
  confirmed,
  fixedIp,
  codes,
  note,
  words,
}: {
  court: string;
  system: string;
  endpoint: string;
  homologation: string;
  version: string;
  enabled: boolean;
  confirmed: boolean;
  fixedIp: boolean;
  codes: string;
  note: string;
  words: ChannelWords;
}) {
  const { state, pending, form } = useKeptForm(saveChannelAction.bind(null, court, system), FRESH);
  const id = (name: string) => `canal-${court.toLowerCase()}-${system}-${name}`;
  return (
    <form {...form} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={id("endereco")} name="endpoint" type="url" label={words.endpoint} defaultValue={endpoint} />
        <Field
          id={id("homologacao")}
          name="homologation"
          type="url"
          label={words.homologation}
          hint={words.homologationHint}
          defaultValue={homologation}
        />
      </div>
      <Field id={id("versao")} name="version" label={words.version} defaultValue={version} className="sm:w-60" />
      <Switch name="enabled" label={words.enabled} hint={words.enabledHint} defaultChecked={enabled} />
      <Switch name="confirmed" label={words.confirmed} defaultChecked={confirmed} />
      <Switch name="fixed_ip" label={words.fixedIp} defaultChecked={fixedIp} />
      <TextAreaField
        id={id("codigos")}
        name="codes"
        label={words.codes}
        hint={words.codesHint}
        defaultValue={codes}
        rows={10}
        className="[&_textarea]:font-mono"
      />
      <TextAreaField id={id("nota")} name="note" label={words.note} defaultValue={note} maxLength={2000} rows={3} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        {state.code && !pending ? (
          <p role="alert" className="text-text-primary flex items-center gap-1.5 text-sm">
            <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
            {words.errors[state.code] ?? words.failed}
          </p>
        ) : state.saved && !pending ? (
          <span role="status" className="text-text-muted text-sm">
            {words.saved}
          </span>
        ) : null}
      </div>
    </form>
  );
}
