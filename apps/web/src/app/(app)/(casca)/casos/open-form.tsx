"use client";

// "Abrir um caso à mão" (parity CA-001; the product rule that a registration starts from documents): the form opens on
// the identity and the proof of address, which OneJur reads; each field it filled says so until somebody writes over
// it, and what no document gave is typed beside them. With more than one area or module, it asks first what the case
// is of. Typing everything is the contingency, a quiet button away. What was typed stays when the database refuses.
// The same form registers a person with no case ("Nova pessoa"), with no area and no note.
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "../../../../ui/button.tsx";
import { CepField } from "../../../../ui/cep-field.tsx";
import { DocumentField } from "../../../../ui/document-field.tsx";
import { Field } from "../../../../ui/field.tsx";
import { useKeptForm } from "../../../../ui/kept-form.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { PhoneField } from "../../../../ui/phone-field.tsx";
import { ReadDocument, type ReadDocumentWords } from "../../../../ui/read-document.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import {
  finishCaseReadingAction,
  lookupCaseCepAction,
  openCaseAction,
  requestAddressAction,
  requestIdentityAction,
  startCaseReadingAction,
  type OpenState,
} from "./actions.ts";

const PERSON = ["full_name", "cpf", "birth_date", "nationality"] as const;
const ADDRESS = ["postal_code", "street", "address_number", "complement", "district", "city", "uf"] as const;
type ReadField = (typeof PERSON)[number] | (typeof ADDRESS)[number];
const FIELDS: readonly ReadField[] = [...PERSON, ...ADDRESS];
type Values = Partial<Record<ReadField, string>>;
type Marks = Partial<Record<ReadField, { document: string; kind: string }>>;

export interface OpenWords {
  area: string;
  choose: string;
  person: string;
  fields: Record<ReadField | "email" | "phone", string>;
  cpfHint: string;
  cpfInvalid: string;
  note: string;
  noteHint: string;
  send: string;
  sending: string;
  /** Beside the button while there is nothing to send yet: what it waits for. */
  held: string;
  readMark: string;
  byHand: string;
  identity: ReadDocumentWords;
  address: ReadDocumentWords;
  /** "O OneJur preencheu {fields}. Confira antes de abrir o caso." */
  filled: string;
  notMatch: string;
  nothing: string;
  /** How each group of fields is said in the line above. */
  said: Record<"full_name" | "cpf" | "birth_date" | "nationality" | "address", string>;
  errors: Record<string, string>;
  failed: string;
}

/** What a reading of an identity or a proof of address gave, as @onejur/rules/reading keeps it. */
interface PersonReading {
  matches?: boolean;
  person?: { values?: Values; read?: ReadField[] };
}

const IDENTITY = { start: startCaseReadingAction, finish: finishCaseReadingAction, request: requestIdentityAction };
const ADDRESS_ACTIONS = {
  start: startCaseReadingAction,
  finish: finishCaseReadingAction,
  request: requestAddressAction,
};

export function OpenForm({
  choices,
  words,
  submit = openCaseAction,
  kind = "case",
}: {
  choices: { value: string; label: string }[];
  words: OpenWords;
  /** What the form does: opens a case (the default), or only registers the person (parity CA-095). */
  submit?: (previous: OpenState, form: FormData) => Promise<OpenState>;
  kind?: "case" | "person";
}) {
  const { state, pending, form } = useKeptForm(submit, { code: null, fields: [] } satisfies OpenState);
  const [values, setValues] = useState<Values>({});
  const [marks, setMarks] = useState<Marks>({});
  // A field drawn again when a reading or the CEP gives it a value: masked fields keep what is typed in them.
  const [drawn, setDrawn] = useState(0);
  const [byHand, setByHand] = useState(false);
  const [, startLooking] = useTransition();

  const unmark = (name: string) =>
    setMarks((current) => {
      if (!(name in current)) return current;
      const next = { ...current };
      delete next[name as ReadField];
      return next;
    });

  const onRead =
    (kind: "identity" | "address_proof", fields: readonly ReadField[]) =>
    (result: Record<string, unknown>, document: string): string => {
      const reading = result as PersonReading;
      if (reading.matches === false) return words.notMatch;
      const got: Values = {};
      for (const field of fields) {
        const value = reading.person?.values?.[field];
        if (value) got[field] = field === "birth_date" ? value.slice(0, 10) : value;
      }
      const names = Object.keys(got) as ReadField[];
      if (names.length === 0) return words.nothing;
      setValues((current) => ({ ...current, ...got }));
      setMarks((current) => ({
        ...current,
        ...Object.fromEntries(names.map((field) => [field, { document, kind }])),
      }));
      setDrawn((n) => n + 1);
      const said = [
        ...PERSON.filter((field) => got[field]).map((field) => words.said[field]),
        ...(ADDRESS.some((field) => got[field]) ? [words.said.address] : []),
      ];
      return words.filled.replace("{fields}", said.join(", "));
    };

  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const wrong = (field: string) => (state.fields.includes(field) ? (words.errors.invalid ?? words.failed) : undefined);
  const hint = (field: ReadField, other?: string) => (marks[field] ? words.readMark : other);
  const field = (name: ReadField, extra: Record<string, unknown> = {}) => (
    <Field
      key={`${name}-${drawn}`}
      name={name}
      label={words.fields[name]}
      defaultValue={values[name] ?? ""}
      hint={hint(name)}
      error={wrong(name)}
      {...extra}
    />
  );

  const showFields = byHand || Object.keys(values).length > 0 || state.code !== null;
  let fields: ReactNode = null;
  if (showFields) {
    fields = (
      <>
        {field("full_name", { required: true, minLength: 3, maxLength: 160, autoComplete: "off" })}
        <div className="grid gap-4 sm:grid-cols-2">
          <DocumentField
            key={`cpf-${drawn}`}
            name="cpf"
            label={words.fields.cpf}
            defaultValue={values.cpf ?? ""}
            hint={hint("cpf", words.cpfHint)}
            invalidMessage={words.cpfInvalid}
            error={wrong("cpf")}
          />
          {field("birth_date", { type: "date" })}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("nationality", { maxLength: 60 })}
          <PhoneField name="phone" label={words.fields.phone} error={wrong("phone")} />
        </div>
        <Field name="email" label={words.fields.email} type="email" maxLength={160} error={wrong("email")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <CepField
            key={`postal_code-${drawn}`}
            name="postal_code"
            label={words.fields.postal_code}
            defaultValue={values.postal_code ?? ""}
            hint={hint("postal_code")}
            onComplete={(cep) =>
              startLooking(async () => {
                const found = await lookupCaseCepAction(cep);
                if (!found) return;
                setValues((current) => ({ ...current, postal_code: cep, ...found }));
                setDrawn((n) => n + 1);
              })
            }
          />
          {field("street", { maxLength: 160 })}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {field("address_number", { maxLength: 20 })}
          {field("complement", { maxLength: 120 })}
          {field("district", { maxLength: 120 })}
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          {field("city", { maxLength: 120 })}
          {field("uf", { maxLength: 2, autoCapitalize: "characters" })}
        </div>
      </>
    );
  }

  return (
    <form
      {...form}
      className="flex flex-col gap-5"
      onInput={(event) => {
        const target = event.target as HTMLInputElement;
        if (!target.name) return;
        unmark(target.name);
        // What is typed is kept, so a field drawn again by the next reading shows it.
        if ((FIELDS as readonly string[]).includes(target.name)) {
          setValues((current) => ({ ...current, [target.name]: target.value }));
        }
      }}
    >
      {kind === "person" ? null : choices.length > 1 ? (
        <SelectField name="area" label={words.area} options={choices} placeholder={words.choose} required />
      ) : (
        <input type="hidden" name="area" value={choices[0]?.value ?? ""} />
      )}
      <fieldset className="flex flex-col gap-4">
        <legend className="text-text-primary mb-2 text-base font-bold">{words.person}</legend>
        <ReadDocument actions={IDENTITY} words={words.identity} onRead={onRead("identity", PERSON)} />
        <ReadDocument actions={ADDRESS_ACTIONS} words={words.address} onRead={onRead("address_proof", ADDRESS)} />
        {showFields ? null : (
          <Button variant="text" size="sm" className="self-start" onClick={() => setByHand(true)}>
            {words.byHand}
          </Button>
        )}
        {fields}
      </fieldset>
      {kind === "person" ? null : (
        <TextAreaField name="note" label={words.note} hint={words.noteHint} maxLength={2000} rows={3} />
      )}
      <input type="hidden" name="read" value={JSON.stringify(marks)} />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {/* The button stays in sight at the foot while the fields scroll, and says what it waits for while it waits. */}
      <div className="bg-background-paper sticky bottom-0 z-10 flex flex-wrap items-center gap-3 py-3">
        <Button type="submit" disabled={pending || !showFields}>
          {pending ? words.sending : words.send}
        </Button>
        {showFields ? null : <span className="text-text-muted text-sm">{words.held}</span>}
      </div>
    </form>
  );
}
