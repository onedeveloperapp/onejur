"use client";

// "Editar processo" (parity TB-016): what OneJur planned of a case's lawsuit, kept or changed by a person (the state
// court, the comarca and the unit, the kind, the forum and, when it is not the client's domicile, where and why, the
// opposing parties, the subject, each claimant's value and free justice, the lawyers who sign), and confirmed by saving.
// The form keeps what was typed when the server refuses, and says the outcome where the person acted. A lawsuit may
// be against more than one opposing party (the user, 2026-12-17): each is a row with its name and its CPF or CNPJ, the
// first the main one; "Adicionar outra parte contrária" at the list's foot adds a row, and with more than one each row
// says which it is and takes "Tirar" beside its name.
import { PlusIcon } from "@phosphor-icons/react/ssr";
import { useState } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { DocumentField } from "../../../../../ui/document-field.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { useKeptForm } from "../../../../../ui/kept-form.ts";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { Switch } from "../../../../../ui/switch.tsx";
import { ToggleChip } from "../../../../../ui/toggle-chip.tsx";
import { saveLawsuitAction } from "./actions.ts";

export interface LawsuitFormWords {
  open: string;
  court: string;
  comarca: string;
  unit: string;
  unitHint: string;
  kind: string;
  kinds: { value: string; label: string }[];
  forum: string;
  bases: { value: string; label: string }[];
  forumCity: string;
  forumUf: string;
  forumReason: string;
  opponentName: string;
  opponentDoc: string;
  opponentDocInvalid: string;
  /** "Parte contrária {position}", the head of a row when there are several. */
  opponentN: string;
  opponentAdd: string;
  opponentRemove: string;
  subject: string;
  claim: string;
  claimHint: string;
  freeJustice: string;
  lawyers: string;
  save: string;
  saving: string;
  saved: string;
  cancel: string;
  failed: string;
  errors: Record<string, string>;
}

export interface LawsuitFormValues {
  court: string | null;
  comarca: string;
  unit: string;
  kind: string | null;
  forumBasis: string;
  forumCity: string;
  forumUf: string;
  forumReason: string;
  /** The opposing parties in order, the first the main one. */
  opponents: { name: string; doc: string }[];
  subject: string;
  claimants: { partyId: string; name: string; claim: string; freeJustice: boolean }[];
  lawyers: string[];
}

export function LawsuitForm({
  caseId,
  lawsuitId,
  values,
  courts,
  maySign,
  words,
  startOpen,
}: {
  caseId: string;
  lawsuitId: string;
  values: LawsuitFormValues;
  courts: { value: string; label: string }[];
  maySign: { value: string; label: string }[];
  words: LawsuitFormWords;
  startOpen: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const [basis, setBasis] = useState(values.forumBasis);
  // Each row of an opposing party by a key of its own, so taking one out keeps what was typed in the others; the
  // rows start again from what is saved each time the form opens.
  const saved = values.opponents.length > 0 ? values.opponents : [{ name: "", doc: "" }];
  const seeded = (from: number) => saved.map((o, index) => ({ key: from + index, ...o }));
  const [rows, setRows] = useState(() => seeded(0));
  const [nextKey, setNextKey] = useState(saved.length);
  const addRow = () => {
    setRows((current) => [...current, { key: nextKey, name: "", doc: "" }]);
    setNextKey((key) => key + 1);
  };
  const openForm = () => {
    setRows(seeded(nextKey));
    setNextKey((key) => key + saved.length);
    setOpen(true);
  };
  const { state, pending, form } = useKeptForm(saveLawsuitAction.bind(null, caseId, lawsuitId), {
    code: null,
    saved: false,
  });
  if (!open) {
    return (
      <span className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={openForm}>
          {words.open}
        </Button>
        {state.saved ? (
          <span role="status" className="text-text-primary text-sm">
            {words.saved}
          </span>
        ) : null}
      </span>
    );
  }
  return (
    <form {...form} className="border-grey-100 flex flex-col gap-3 rounded-lg border p-4">
      <div className="grid gap-3 md:grid-cols-2">
        <SelectField name="court" label={words.court} options={courts} defaultValue={values.court ?? ""} />
        <Field name="comarca" label={words.comarca} defaultValue={values.comarca} maxLength={80} />
        <Field name="unit" label={words.unit} hint={words.unitHint} defaultValue={values.unit} maxLength={200} />
        <SelectField name="kind" label={words.kind} options={words.kinds} defaultValue={values.kind ?? ""} />
      </div>
      <SelectField
        name="forum_basis"
        label={words.forum}
        options={words.bases}
        value={basis}
        onChange={(event) => setBasis(event.target.value)}
      />
      {basis !== "domicile" ? (
        <div className="grid gap-3 md:grid-cols-3">
          <Field name="forum_city" label={words.forumCity} defaultValue={values.forumCity} maxLength={80} />
          <Field name="forum_uf" label={words.forumUf} defaultValue={values.forumUf} maxLength={2} />
          <Field name="forum_reason" label={words.forumReason} defaultValue={values.forumReason} maxLength={500} />
        </div>
      ) : null}
      <div className="flex flex-col gap-3">
        {rows.map((row, index) => (
          <div key={row.key} className="flex flex-col gap-2">
            {rows.length > 1 ? (
              <span className="flex items-center justify-between gap-3">
                <span className="text-text-primary text-sm font-semibold">
                  {words.opponentN.replace("{position}", String(index + 1))}
                </span>
                <Button
                  variant="text"
                  size="sm"
                  onClick={() => setRows((current) => current.filter((other) => other.key !== row.key))}
                >
                  {words.opponentRemove}
                </Button>
              </span>
            ) : null}
            <div className="grid gap-3 md:grid-cols-2">
              <Field
                id={`campo-opponent_name-${row.key}`}
                name="opponent_name"
                label={words.opponentName}
                defaultValue={row.name}
                maxLength={200}
              />
              <DocumentField
                id={`campo-opponent_doc-${row.key}`}
                name="opponent_doc"
                label={words.opponentDoc}
                defaultValue={row.doc}
                invalidMessage={words.opponentDocInvalid}
              />
            </div>
          </div>
        ))}
        {rows.length < 10 ? (
          <span>
            <Button variant="text" size="sm" onClick={addRow}>
              <PlusIcon size={16} aria-hidden />
              {words.opponentAdd}
            </Button>
          </span>
        ) : null}
      </div>
      <Field name="subject" label={words.subject} defaultValue={values.subject} maxLength={300} />
      {values.claimants.map((claimant) => (
        <div key={claimant.partyId} className="grid items-end gap-3 md:grid-cols-2">
          <input type="hidden" name="claimant" value={claimant.partyId} />
          <Field
            name={`claim_${claimant.partyId}`}
            label={words.claim.replace("{name}", claimant.name)}
            hint={words.claimHint}
            defaultValue={claimant.claim}
            inputMode="decimal"
            maxLength={20}
          />
          <Switch name={`free_${claimant.partyId}`} label={words.freeJustice} defaultChecked={claimant.freeJustice} />
        </div>
      ))}
      {maySign.length > 0 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-text-primary mb-1 text-sm font-semibold">{words.lawyers}</legend>
          <span className="flex flex-wrap gap-2">
            {maySign.map((lawyer) => (
              <ToggleChip
                key={lawyer.value}
                name="lawyer"
                value={lawyer.value}
                defaultChecked={values.lawyers.includes(lawyer.value)}
              >
                {lawyer.label}
              </ToggleChip>
            ))}
          </span>
        </fieldset>
      ) : null}
      <span className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        <Button variant="text" onClick={() => setOpen(false)} disabled={pending}>
          {words.cancel}
        </Button>
        {state.code ? (
          <span role="status" className="text-text-primary text-sm">
            {words.errors[state.code] ?? words.failed}
          </span>
        ) : state.saved ? (
          <span role="status" className="text-text-primary text-sm">
            {words.saved}
          </span>
        ) : null}
      </span>
    </form>
  );
}
