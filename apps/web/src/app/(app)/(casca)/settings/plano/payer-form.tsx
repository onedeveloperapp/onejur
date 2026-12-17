"use client";

// Who pays, in the side panel of "Plano e pagamentos" (parity ID-055): the name, the CPF or CNPJ, the e-mail and, if
// the firm wants them on the charge, the CEP, the number and a mobile. Each refusal is said at its field and what was
// typed stays. Once saved the panel closes onto the page, which shows the new data and says on the card of who pays
// that it was saved; opened by its own address, the page goes there instead.
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { CepField } from "../../../../../ui/cep-field.tsx";
import { DocumentField } from "../../../../../ui/document-field.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { useKeptForm } from "../../../../../ui/kept-form.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import { PhoneField } from "../../../../../ui/phone-field.tsx";
import { savePayerAction } from "../../assinatura/actions.ts";
import { SAVED } from "../saved-ids.ts";
import { announceSaved } from "../saved-note.tsx";
import type { PayerValues } from "../../assinatura/checkout-form.tsx";

export interface PayerWords {
  fields: Record<keyof PayerValues, string>;
  documentInvalid: string;
  save: string;
  saving: string;
  failed: string;
  errors: Record<string, string>;
}

const FIELD_OF: Record<string, keyof PayerValues> = {
  name_invalid: "name",
  document_invalid: "document",
  email_invalid: "email",
  postal_code_invalid: "postalCode",
  number_invalid: "addressNumber",
  phone_invalid: "phone",
};

export function PayerForm({ values, inPanel, words }: { values: PayerValues; inPanel: boolean; words: PayerWords }) {
  const router = useRouter();
  const { state, pending, form } = useKeptForm(savePayerAction, { code: null, done: false });
  useEffect(() => {
    if (!state.done) return;
    announceSaved(SAVED.payer);
    if (inPanel) router.back();
    else router.push("/settings/plano");
  }, [state.done, inPanel, router]);
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const at = state.code ? FIELD_OF[state.code] : undefined;
  const errorAt = (field: keyof PayerValues) => (at === field ? error : null);
  const f = words.fields;
  return (
    <form {...form} className="flex flex-col gap-4">
      <Field name="name" label={f.name} defaultValue={values.name} required maxLength={120} error={errorAt("name")} />
      <DocumentField
        name="document"
        label={f.document}
        defaultValue={values.document}
        required
        invalidMessage={words.documentInvalid}
        error={errorAt("document")}
      />
      <Field
        name="email"
        type="email"
        label={f.email}
        defaultValue={values.email}
        required
        maxLength={254}
        autoComplete="email"
        error={errorAt("email")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <CepField
          name="postalCode"
          label={f.postalCode}
          defaultValue={values.postalCode}
          error={errorAt("postalCode")}
        />
        <Field
          name="addressNumber"
          label={f.addressNumber}
          defaultValue={values.addressNumber}
          maxLength={20}
          error={errorAt("addressNumber")}
        />
      </div>
      <PhoneField name="phone" label={f.phone} defaultValue={values.phone} error={errorAt("phone")} />
      {error && !at ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" disabled={pending || state.done} className="self-start">
        {pending ? words.saving : words.save}
      </Button>
    </form>
  );
}
