"use client";

// The ways OneJur files on one court screen (parity TB-108): the browser and the extension as toggles, the court's
// written rule with the day it was read, and whether the screen asks the lawyer's contact, saved together. A refusal is
// said beside the button, in place, and what was typed stays.
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { useKeptForm } from "../../../../ui/kept-form.ts";
import { Switch } from "../../../../ui/switch.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import { ToggleChip } from "../../../../ui/toggle-chip.tsx";
import { saveScreenAction, type ScreenState } from "./actions.ts";

export interface ScreenWords {
  ways: string;
  browser: string;
  extension: string;
  browserCertificate: string;
  ruleNote: string;
  ruleNoteHint: string;
  ruleReadOn: string;
  asksContact: string;
  asksContactHint: string;
  save: string;
  saving: string;
  saved: string;
  failed: string;
  errors: Record<string, string>;
}

const FRESH: ScreenState = { code: null, saved: false };

export function ScreenForm({
  screenKey,
  ways,
  ruleNote,
  ruleReadOn,
  asksContact,
  certificate,
  words,
}: {
  screenKey: string;
  ways: readonly ("browser" | "extension")[];
  ruleNote: string;
  ruleReadOn: string;
  asksContact: boolean;
  /** The screen's login asks the certificate: OneJur's browser never enters it. */
  certificate: boolean;
  words: ScreenWords;
}) {
  const { state, pending, form } = useKeptForm(saveScreenAction.bind(null, screenKey), FRESH);
  return (
    <form {...form} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="text-text-primary mb-2 text-sm font-semibold">{words.ways}</legend>
        <div className="flex flex-wrap gap-2">
          <ToggleChip
            name="ways"
            value="browser"
            defaultChecked={ways.includes("browser") && !certificate}
            disabled={certificate}
          >
            {words.browser}
          </ToggleChip>
          <ToggleChip name="ways" value="extension" defaultChecked={ways.includes("extension")}>
            {words.extension}
          </ToggleChip>
        </div>
        {certificate ? <p className="text-text-muted text-xs">{words.browserCertificate}</p> : null}
      </fieldset>
      <TextAreaField
        id={`tela-${screenKey}-regra`}
        name="rule_note"
        label={words.ruleNote}
        hint={words.ruleNoteHint}
        defaultValue={ruleNote}
        maxLength={2000}
        rows={4}
      />
      <Field
        id={`tela-${screenKey}-lida`}
        name="rule_read_on"
        type="date"
        label={words.ruleReadOn}
        defaultValue={ruleReadOn}
        className="sm:w-60"
      />
      <Switch name="asks_contact" label={words.asksContact} hint={words.asksContactHint} defaultChecked={asksContact} />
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
