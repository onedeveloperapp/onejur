"use client";

// The firm's name and office as fields (parity ID-021 to ID-023), the same in "Dados do escritório" and in the setup's
// step "O escritório". They start from the firm's own papers: the person sends one (the letterhead, a power of
// attorney, a fee contract, a proof of address) and OneJur reads it into the fields, each marked as read until somebody
// writes over it; what OneJur read by itself of the letterhead is marked too, until a person confirms it. The CEP comes
// alone first (the owner, 2026-12-17): it fills the street, the district, the city and the state, which then show,
// editable, with whether it found them; the rest of the address shows at once where it has something, where the person
// fills it without the CEP, or where a refusal names one of its fields. A CEP with no answer never stops the form. A
// field nobody wrote in follows what the page reads, so a reading that ends while the form is open arrives in it.
import { formatCep, formatCnpj, formatPhoneBr } from "@onejur/fields";
import { useState, useTransition } from "react";
import { CepField } from "../../../../../ui/cep-field.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { ReadDocument, type ReadDocumentWords } from "../../../../../ui/read-document.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { lookupCepAction } from "./actions.ts";
import { finishReadingAction, requestReadingAction, startReadingAction } from "./reading-actions.ts";

export interface OfficeValues {
  name: string;
  email: string;
  phone: string;
  postalCode: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  uf: string;
  societyUf: string;
  societyNumber: string;
  cnpj: string;
}
export type OfficeField = keyof OfficeValues;

/** What OneJur read of the firm and nobody confirmed yet, by the groups the database marks. */
export type OfficeReadGroup = "address" | "email" | "phone" | "society" | "cnpj";

export interface OfficeFieldsWords {
  fields: Record<OfficeField, string>;
  sectionAddress: string;
  addressLead: string;
  sectionSociety: string;
  societyLead: string;
  choose: string;
  looking: string;
  found: string;
  notFound: string;
  /** "Preencher sem o CEP": the address's fields, for who does not know it. */
  byHand: string;
  reading: ReadDocumentWords;
  readFilled: string;
  readNotMatch: string;
  readNothing: string;
  readMark: string;
}

/** Where a refusal of the form's is said. */
export const OFFICE_FIELD_OF: Record<string, OfficeField> = {
  firm_name_invalid: "name",
  postal_code_invalid: "postalCode",
  uf_invalid: "uf",
  email_invalid: "email",
  phone_invalid: "phone",
  society_incomplete: "societyNumber",
  cnpj_invalid: "cnpj",
};

const GROUP_OF: Partial<Record<OfficeField, OfficeReadGroup>> = {
  email: "email",
  phone: "phone",
  postalCode: "address",
  street: "address",
  number: "address",
  complement: "address",
  district: "address",
  city: "address",
  uf: "address",
  societyUf: "society",
  societyNumber: "society",
  cnpj: "cnpj",
};

/** The fields of the form, by the names a reading of a paper gives them. */
const FIELD_READ: Record<string, OfficeField> = {
  postal_code: "postalCode",
  street: "street",
  address_number: "number",
  complement: "complement",
  district: "district",
  city: "city",
  uf: "uf",
  email: "email",
  phone: "phone",
  society_uf: "societyUf",
  society_number: "societyNumber",
  cnpj: "cnpj",
};

const ACTIONS = { start: startReadingAction, finish: finishReadingAction, request: requestReadingAction };

/** What a reading of a paper of the firm gave, as @onejur/rules/reading keeps it. */
interface PaperReading {
  matches?: boolean;
  office?: Partial<Record<string, string>>;
}

export function OfficeFields({
  values,
  read,
  ufs,
  words,
  errorAt,
}: {
  values: OfficeValues;
  read: readonly OfficeReadGroup[];
  ufs: { value: string; label: string }[];
  words: OfficeFieldsWords;
  errorAt: (field: OfficeField) => string | null;
}) {
  // What the person wrote, or a document they sent filled; every other field shows what the page read.
  const [typed, setTyped] = useState<Partial<OfficeValues>>({});
  const [filled, setFilled] = useState<ReadonlySet<OfficeField>>(new Set());
  // The CEP's field keeps what is typed in it: it is drawn again only when a reading gives it another. Its key is
  // frozen at the first keystroke as it was, so typing never mounts it again (which emptied it and took the focus).
  const [drawn, setDrawn] = useState(0);
  const [cepTyped, setCepTyped] = useState(false);
  const [cepKey, setCepKey] = useState<string | null>(null);
  const [lookup, setLookup] = useState<"found" | "not_found" | null>(null);
  const [looking, startLooking] = useTransition();
  const [byHand, setByHand] = useState(false);
  const shown = (field: OfficeField) => typed[field] ?? values[field];
  const addressRest: OfficeField[] = ["street", "number", "complement", "district", "city", "uf"];
  const addressOpen =
    byHand || looking || lookup !== null || addressRest.some((name) => shown(name) !== "" || errorAt(name) !== null);

  const unmark = (field: OfficeField) =>
    setFilled((current) => {
      if (!current.has(field)) return current;
      const next = new Set(current);
      next.delete(field);
      return next;
    });
  const write = (field: OfficeField, value: string) => {
    setTyped((current) => ({ ...current, [field]: value }));
    unmark(field);
  };
  const markOf = (field: OfficeField) => {
    const group = GROUP_OF[field];
    const touched = field === "postalCode" ? cepTyped : typed[field] !== undefined;
    const unconfirmed = !touched && group && read.includes(group) && values[field] !== "";
    return filled.has(field) || unconfirmed ? words.readMark : undefined;
  };

  const find = (cep: string) =>
    startLooking(async () => {
      const found = await lookupCepAction(cep);
      if (!found) {
        setLookup("not_found");
        return;
      }
      setTyped((current) => ({
        ...current,
        ...(found.street ? { street: found.street } : {}),
        ...(found.district ? { district: found.district } : {}),
        ...(found.city ? { city: found.city } : {}),
        ...(found.uf ? { uf: found.uf } : {}),
      }));
      setLookup("found");
    });

  /** What was read fills its fields; a field the paper left blank keeps what was there. */
  const onRead = (result: Record<string, unknown>): string => {
    const reading = result as PaperReading;
    const got: Partial<OfficeValues> = {};
    for (const [name, value] of Object.entries(reading.office ?? {})) {
      const field = FIELD_READ[name];
      if (field && value) got[field] = value;
    }
    const fields = Object.keys(got) as OfficeField[];
    if (reading.matches === false) return words.readNotMatch;
    if (fields.length === 0) return words.readNothing;
    setTyped((current) => ({ ...current, ...got }));
    setFilled(new Set(fields));
    if (got.postalCode) {
      setDrawn((count) => count + 1);
      setCepTyped(false);
    }
    setLookup(null);
    return words.readFilled;
  };

  const f = words.fields;
  const field = (name: OfficeField, more: Omit<Parameters<typeof Field>[0], "name" | "label"> = {}) => (
    <Field
      name={name}
      label={f[name]}
      value={shown(name)}
      onChange={(event) => write(name, event.target.value)}
      hint={markOf(name)}
      error={errorAt(name)}
      {...more}
    />
  );
  const state = (name: "uf" | "societyUf") => (
    <SelectField
      name={name}
      label={f[name]}
      options={ufs}
      placeholder={words.choose}
      value={shown(name)}
      onChange={(event) => write(name, event.target.value)}
      hint={markOf(name)}
      error={errorAt(name)}
    />
  );
  return (
    <>
      <ReadDocument actions={ACTIONS} words={words.reading} onRead={onRead} word />
      {field("name", { required: true, maxLength: 120 })}
      <div className="grid gap-4 sm:grid-cols-2">
        {field("email", { type: "email", autoComplete: "email", maxLength: 160 })}
        {field("phone", {
          type: "tel",
          inputMode: "tel",
          autoComplete: "tel-national",
          placeholder: "(00) 0000-0000",
          value: formatPhoneBr(shown("phone")),
        })}
      </div>
      <fieldset className="flex flex-col gap-4">
        <legend className="text-text-primary mb-1 text-base font-bold">{words.sectionAddress}</legend>
        <CepField
          key={drawn > 0 ? `documento-${drawn}` : (cepKey ?? `lido-${values.postalCode}`)}
          name="postalCode"
          label={f.postalCode}
          defaultValue={formatCep(shown("postalCode"))}
          onComplete={find}
          onInput={() => {
            setCepTyped(true);
            setCepKey((frozen) => frozen ?? `lido-${values.postalCode}`);
            unmark("postalCode");
          }}
          error={errorAt("postalCode")}
          hint={
            looking
              ? words.looking
              : lookup === "found"
                ? words.found
                : lookup === "not_found"
                  ? words.notFound
                  : (markOf("postalCode") ?? (shown("postalCode") === "" ? words.addressLead : undefined))
          }
        />
        {addressOpen ? null : (
          <button
            type="button"
            className="text-primary self-start text-sm font-semibold"
            onClick={() => setByHand(true)}
          >
            {words.byHand}
          </button>
        )}
        {/* Kept in the form while folded, so what it holds is sent as it is. */}
        <div className={addressOpen ? "flex flex-col gap-4" : "hidden"}>
          {field("street", { autoComplete: "address-line1", maxLength: 160 })}
          <div className="grid gap-4 sm:grid-cols-2">
            {field("number", { maxLength: 20 })}
            {field("complement", { maxLength: 80 })}
          </div>
          {field("district", { maxLength: 80 })}
          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            {field("city", { autoComplete: "address-level2", maxLength: 80 })}
            {state("uf")}
          </div>
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-4">
        <legend className="text-text-primary mb-1 text-base font-bold">{words.sectionSociety}</legend>
        <p className="text-text-secondary-dark text-sm">{words.societyLead}</p>
        <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
          {state("societyUf")}
          {field("societyNumber", { inputMode: "numeric", maxLength: 10 })}
        </div>
        {field("cnpj", {
          inputMode: "numeric",
          autoComplete: "off",
          placeholder: "00.000.000/0000-00",
          value: formatCnpj(shown("cnpj")),
        })}
      </fieldset>
    </>
  );
}
