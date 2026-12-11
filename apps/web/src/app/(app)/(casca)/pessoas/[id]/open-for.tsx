"use client";

// "Abrir um caso para esta pessoa" on a person's page (parity CA-096; the product rule that a record the firm already
// holds is chosen, never typed again): the person is already in it, so only the area and a note are asked. Opening the
// case goes to it; a refusal stays here in words, with what was chosen kept.
import { useActionState, useState } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { openCaseForAction, type OpenForState } from "../actions.ts";

export interface OpenForWords {
  open: string;
  lead: string;
  area: string;
  choose: string;
  note: string;
  send: string;
  sending: string;
  back: string;
  errors: Record<string, string>;
  failed: string;
}

export function OpenFor({
  person,
  choices,
  words,
}: {
  person: string;
  choices: { value: string; label: string }[];
  words: OpenForWords;
}) {
  const [opened, setOpened] = useState(false);
  const [state, act, pending] = useActionState<OpenForState, FormData>(openCaseForAction, { code: null });
  if (!opened) {
    return (
      <div>
        <Button variant="outline" size="sm" onClick={() => setOpened(true)}>
          {words.open}
        </Button>
      </div>
    );
  }
  return (
    <form action={act} className="border-grey-100 flex flex-col gap-3 rounded-md border p-4">
      <p className="text-text-secondary-dark m-0 text-sm">{words.lead}</p>
      <input type="hidden" name="person" value={person} />
      <SelectField
        name="area"
        label={words.area}
        options={choices}
        placeholder={choices.length > 1 ? words.choose : undefined}
        defaultValue={choices.length === 1 ? choices[0]?.value : ""}
        required
      />
      <TextAreaField name="note" label={words.note} rows={2} maxLength={2000} />
      {state.code ? (
        <p role="alert" className="text-text-primary m-0 flex items-center gap-2 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {words.errors[state.code] ?? words.failed}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? words.sending : words.send}
        </Button>
        <Button variant="text" size="sm" disabled={pending} onClick={() => setOpened(false)}>
          {words.back}
        </Button>
      </div>
    </form>
  );
}
