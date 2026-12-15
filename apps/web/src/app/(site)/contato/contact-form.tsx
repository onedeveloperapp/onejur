"use client";

// The contact form (parity SP-002): name, e-mail and message, each label bound to its field and its error under it;
// a field a person never sees catches robots; what was typed stays when something fails, and the outcome is said in
// place. The words come from the server.
import { useState } from "react";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { contactAction } from "./actions.ts";

export interface ContactWords {
  name: string;
  email: string;
  message: string;
  send: string;
  sending: string;
  sent: string;
  tooMany: string;
  failed: string;
  invalid: Record<"name" | "email" | "message", string>;
}

export function ContactForm({
  words,
  limits,
}: {
  words: ContactWords;
  limits: { name: number; email: number; message: number };
}) {
  const [values, setValues] = useState({ name: "", email: "", message: "", website: "" });
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const set = (key: keyof typeof values) => (event: { target: { value: string } }) =>
    setValues({ ...values, [key]: event.target.value });
  if (sent) {
    return (
      <p role="status" className="text-text-primary text-base">
        {words.sent}
      </p>
    );
  }
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setSaid(null);
        const result = await contactAction(values).catch(() => ({ outcome: "failed" as const, fields: [] }));
        setBusy(false);
        setErrors(result.fields ?? []);
        if (result.outcome === "sent") return setSent(true);
        setSaid(result.outcome === "too_many" ? words.tooMany : result.outcome === "invalid" ? null : words.failed);
      }}
    >
      <Field
        name="name"
        label={words.name}
        autoComplete="name"
        value={values.name}
        maxLength={limits.name}
        onChange={set("name")}
        error={errors.includes("name") ? words.invalid.name : undefined}
      />
      <Field
        name="email"
        type="email"
        label={words.email}
        autoComplete="email"
        value={values.email}
        maxLength={limits.email}
        onChange={set("email")}
        error={errors.includes("email") ? words.invalid.email : undefined}
      />
      <TextAreaField
        name="message"
        label={words.message}
        rows={6}
        value={values.message}
        maxLength={limits.message}
        onChange={set("message")}
        error={errors.includes("message") ? words.invalid.message : undefined}
      />
      <div aria-hidden className="absolute -left-full h-px w-px overflow-hidden">
        <label>
          Site
          <input tabIndex={-1} autoComplete="off" name="website" value={values.website} onChange={set("website")} />
        </label>
      </div>
      <Button type="submit" disabled={busy} className="self-start">
        {busy ? words.sending : words.send}
      </Button>
      {said ? (
        <p role="status" className="text-text-primary text-sm">
          {said}
        </p>
      ) : null}
    </form>
  );
}
