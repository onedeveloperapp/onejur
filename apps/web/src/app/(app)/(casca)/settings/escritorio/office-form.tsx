"use client";

// The firm's name and office in the side panel (parity ID-021, ID-022): the CEP fills the street, the district, the
// city and the state, which stay editable, and says whether it found them; a CEP with no answer never stops the form.
// Each refusal is said at its field. Once saved, the panel closes onto the page, which shows the new data; opened by
// its own address, the page goes there instead.
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { CepField } from "../../../../../ui/cep-field.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { lookupCepAction, saveOfficeAction } from "./actions.ts";
import { useKeptForm } from "../../../../../ui/kept-form.ts";

export interface OfficeValues {
  name: string;
  postalCode: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  uf: string;
  email: string;
  societyUf: string;
  societyNumber: string;
}

export interface OfficeWords {
  fields: Record<keyof OfficeValues, string>;
  sectionAddress: string;
  sectionSociety: string;
  societyLead: string;
  choose: string;
  looking: string;
  found: string;
  notFound: string;
  save: string;
  saving: string;
  failed: string;
  errors: Record<string, string>;
}

const FIELD_OF: Record<string, keyof OfficeValues> = {
  firm_name_invalid: "name",
  postal_code_invalid: "postalCode",
  uf_invalid: "uf",
  email_invalid: "email",
  society_incomplete: "societyNumber",
};

export function OfficeForm({
  values,
  ufs,
  inPanel,
  words,
}: {
  values: OfficeValues;
  ufs: { value: string; label: string }[];
  inPanel: boolean;
  words: OfficeWords;
}) {
  const router = useRouter();
  const { state, pending, form } = useKeptForm(saveOfficeAction, { code: null, done: false });
  const [address, setAddress] = useState({
    street: values.street,
    district: values.district,
    city: values.city,
    uf: values.uf,
  });
  const [lookup, setLookup] = useState<"found" | "not_found" | null>(null);
  const [looking, startLooking] = useTransition();
  useEffect(() => {
    if (!state.done) return;
    if (inPanel) router.back();
    else router.push("/settings/escritorio");
  }, [state.done, inPanel, router]);

  const find = (cep: string) =>
    startLooking(async () => {
      const found = await lookupCepAction(cep);
      if (!found) {
        setLookup("not_found");
        return;
      }
      setAddress((current) => ({
        street: found.street || current.street,
        district: found.district || current.district,
        city: found.city || current.city,
        uf: found.uf || current.uf,
      }));
      setLookup("found");
    });

  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const at = state.code ? FIELD_OF[state.code] : undefined;
  const errorAt = (field: keyof OfficeValues) => (at === field ? error : null);
  const f = words.fields;
  return (
    <form {...form} className="flex flex-col gap-4">
      <Field name="name" label={f.name} defaultValue={values.name} required maxLength={120} error={errorAt("name")} />
      <Field
        name="email"
        type="email"
        label={f.email}
        defaultValue={values.email}
        autoComplete="email"
        maxLength={160}
        error={errorAt("email")}
      />
      <fieldset className="flex flex-col gap-4">
        <legend className="text-text-primary mb-1 text-base font-bold">{words.sectionAddress}</legend>
        <CepField
          name="postalCode"
          label={f.postalCode}
          defaultValue={values.postalCode}
          onComplete={find}
          error={errorAt("postalCode")}
          hint={
            looking
              ? words.looking
              : lookup === "found"
                ? words.found
                : lookup === "not_found"
                  ? words.notFound
                  : undefined
          }
        />
        <Field
          name="street"
          label={f.street}
          value={address.street}
          onChange={(event) => setAddress({ ...address, street: event.target.value })}
          autoComplete="address-line1"
          maxLength={160}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="number" label={f.number} defaultValue={values.number} maxLength={20} />
          <Field name="complement" label={f.complement} defaultValue={values.complement} maxLength={80} />
        </div>
        <Field
          name="district"
          label={f.district}
          value={address.district}
          onChange={(event) => setAddress({ ...address, district: event.target.value })}
          maxLength={80}
        />
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <Field
            name="city"
            label={f.city}
            value={address.city}
            onChange={(event) => setAddress({ ...address, city: event.target.value })}
            autoComplete="address-level2"
            maxLength={80}
          />
          <SelectField
            name="uf"
            label={f.uf}
            options={ufs}
            placeholder={words.choose}
            value={address.uf}
            onChange={(event) => setAddress({ ...address, uf: event.target.value })}
            error={errorAt("uf")}
          />
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-4">
        <legend className="text-text-primary mb-1 text-base font-bold">{words.sectionSociety}</legend>
        <p className="text-text-secondary-dark text-sm">{words.societyLead}</p>
        <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
          <SelectField
            name="societyUf"
            label={f.societyUf}
            options={ufs}
            placeholder={words.choose}
            defaultValue={values.societyUf}
          />
          <Field
            name="societyNumber"
            label={f.societyNumber}
            inputMode="numeric"
            defaultValue={values.societyNumber}
            maxLength={10}
            error={errorAt("societyNumber")}
          />
        </div>
      </fieldset>
      {error && !at ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" disabled={pending || state.done} className="self-start">
        {pending ? words.saving : words.save}
      </Button>
    </form>
  );
}
