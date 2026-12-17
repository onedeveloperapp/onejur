"use client";

// "Abrir um caso para esta pessoa" on a person's page (parity CA-096; the product rule that a record the firm already
// holds is chosen, never typed again): the person is already in it, so only the area and a note are asked. It opens in
// a panel at the side, as every registration does, from the foot of the card of the person's cases; what was typed is
// kept by the panel's own guard and by a form that never resets what it sent. Opening the case goes to it; a refusal
// stays in the panel in words, with what was chosen kept.
import { PlusIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "../../../../../ui/button.tsx";
import { Drawer } from "../../../../../ui/drawer.tsx";
import { useKeptForm } from "../../../../../ui/kept-form.ts";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { openCaseForAction, type OpenForState } from "../actions.ts";

export interface OpenForWords {
  add: string;
  title: string;
  lead: string;
  area: string;
  choose: string;
  note: string;
  send: string;
  sending: string;
  close: string;
  errors: Record<string, string>;
  failed: string;
}

export function OpenFor({
  person,
  name,
  choices,
  words,
}: {
  person: string;
  name: string;
  choices: { value: string; label: string }[];
  words: OpenForWords;
}) {
  const [opened, setOpened] = useState(false);
  return (
    <>
      <div className="border-grey-100 border-t pt-3">
        <Button variant="text" size="sm" onClick={() => setOpened(true)}>
          <PlusIcon size={16} aria-hidden />
          {words.add}
        </Button>
      </div>
      {opened
        ? createPortal(
            <OpenForPanel
              person={person}
              name={name}
              choices={choices}
              words={words}
              onClose={() => setOpened(false)}
            />,
            document.body,
          )
        : null}
    </>
  );
}

function OpenForPanel({
  person,
  name,
  choices,
  words,
  onClose,
}: {
  person: string;
  name: string;
  choices: { value: string; label: string }[];
  words: OpenForWords;
  onClose: () => void;
}) {
  const { state, pending, form } = useKeptForm<OpenForState>(openCaseForAction, { code: null });
  const id = `open-for-${person}`;
  return (
    <Drawer
      title={words.title}
      closeLabel={words.close}
      closeIcon={<XIcon size={20} aria-hidden />}
      onClose={pending ? () => {} : onClose}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button type="submit" form={id} disabled={pending}>
            {pending ? words.sending : words.send}
          </Button>
        </div>
      }
    >
      <p className="text-text-primary m-0 text-base font-semibold">{name}</p>
      <p className="text-text-secondary-dark m-0 text-sm">{words.lead}</p>
      <form id={id} {...form} className="flex flex-col gap-3">
        <input type="hidden" name="person" value={person} />
        <SelectField
          name="area"
          label={words.area}
          options={choices}
          placeholder={choices.length > 1 ? words.choose : undefined}
          defaultValue={choices.length === 1 ? choices[0]?.value : ""}
          required
        />
        <TextAreaField name="note" label={words.note} rows={3} maxLength={2000} />
        {state.code ? (
          <p role="alert" className="text-text-primary m-0 flex items-center gap-2 text-sm">
            <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
            {words.errors[state.code] ?? words.failed}
          </p>
        ) : null}
      </form>
    </Drawer>
  );
}
