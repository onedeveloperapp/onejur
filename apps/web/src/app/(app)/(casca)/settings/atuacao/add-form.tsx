"use client";

// The registration at the bar in the side panel (parity ID-020): the state, the number as the card of the bar writes
// it and whether it is the principal; once the database takes it, the panel closes onto the list, which shows it and
// says it was added (RegistrationSaved, on the list's card). Opened by its own address, the page goes to the list
// instead.
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { SAVED } from "../saved-ids.ts";
import { announceSaved } from "../saved-note.tsx";
import { addRegistrationAction } from "./actions.ts";
import { useKeptForm } from "../../../../../ui/kept-form.ts";

export interface AddWords {
  uf: string;
  number: string;
  kind: string;
  choose: string;
  add: string;
  adding: string;
  failed: string;
  errors: Record<string, string>;
}

const FIELD_OF: Record<string, "uf" | "number"> = {
  state_already_registered: "uf",
  registration_invalid: "number",
  registration_in_use: "number",
};

export function AddRegistrationForm({
  ufs,
  kinds,
  kind,
  inPanel,
  words,
}: {
  ufs: { value: string; label: string }[];
  kinds: { value: string; label: string }[];
  kind: "principal" | "suplementar";
  inPanel: boolean;
  words: AddWords;
}) {
  const router = useRouter();
  const { state, pending, form } = useKeptForm(addRegistrationAction, { code: null, done: false });
  useEffect(() => {
    if (!state.done) return;
    announceSaved(SAVED.registration);
    if (inPanel) router.back();
    else router.push("/settings/atuacao");
  }, [state.done, inPanel, router]);
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const at = state.code ? FIELD_OF[state.code] : undefined;
  return (
    <form {...form} className="flex flex-col gap-4">
      <SelectField
        name="uf"
        label={words.uf}
        options={ufs}
        placeholder={words.choose}
        required
        error={at === "uf" ? error : null}
      />
      <Field
        name="number"
        label={words.number}
        inputMode="text"
        autoComplete="off"
        required
        maxLength={20}
        error={at === "number" ? error : null}
      />
      <SelectField name="kind" label={words.kind} options={kinds} defaultValue={kind} required />
      {error && !at ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" disabled={pending || state.done} className="self-start">
        {pending ? words.adding : words.add}
      </Button>
    </form>
  );
}
