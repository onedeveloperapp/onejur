"use client";

// The company that runs OneJur and the site's main action (SP-012, SP-013, SP-031): saved together; what was typed stays
// when refused; the outcome said in place. The CNPJ in the kit's document field (masked, its check digits checked at
// the field), read from the form when it is sent; the server keeps the digits.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { DocumentField } from "../../../../ui/document-field.tsx";
import { Field } from "../../../../ui/field.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { saveSiteAction } from "./actions.ts";

export interface SiteFormWords {
  name: string;
  cnpj: string;
  city: string;
  stage: string;
  stages: { contact: string; signup: string };
  save: string;
  saved: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
}

export function SiteForm({
  value,
  words,
}: {
  value: { name: string; cnpj: string; city: string; stage: "contact" | "signup" };
  words: SiteFormWords;
}) {
  const router = useRouter();
  const [form, setForm] = useState({ name: value.name, city: value.city, stage: value.stage });
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setSaid(null);
        const typed = new FormData(event.currentTarget).get("cnpj");
        const cnpj = typeof typed === "string" ? typed : "";
        const result = await saveSiteAction({ ...form, cnpj }).catch(() => ({ code: "failed" }));
        setBusy(false);
        setSaid(result.code ? (words.errors[result.code] ?? words.failed) : words.saved);
        if (!result.code) start(() => router.refresh());
      }}
    >
      <Field
        name="name"
        label={words.name}
        value={form.name}
        maxLength={160}
        onChange={(e) => setForm({ ...form, name: e.target.value })}
      />
      <DocumentField
        name="cnpj"
        label={words.cnpj}
        defaultValue={value.cnpj}
        invalidMessage={words.errors.cnpj_invalid ?? words.failed}
      />
      <Field
        name="city"
        label={words.city}
        value={form.city}
        maxLength={80}
        onChange={(e) => setForm({ ...form, city: e.target.value })}
      />
      <SelectField
        name="stage"
        label={words.stage}
        value={form.stage}
        options={[
          { value: "contact", label: words.stages.contact },
          { value: "signup", label: words.stages.signup },
        ]}
        onChange={(e) => setForm({ ...form, stage: e.target.value as "contact" | "signup" })}
      />
      <Button type="submit" disabled={busy} className="self-start">
        {busy ? words.working : words.save}
      </Button>
      {said ? (
        <p role="status" className="text-text-primary text-sm">
          {said}
        </p>
      ) : null}
    </form>
  );
}
