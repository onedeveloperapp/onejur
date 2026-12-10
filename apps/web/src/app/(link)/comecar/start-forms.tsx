"use client";

import { useActionState } from "react";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { foundAction, joinAction } from "./actions.ts";

export interface StartWords {
  errors: Record<string, string>;
  failed: string;
}

export function FoundForm({
  invitation,
  firmName,
  functions,
  words,
}: {
  invitation: string;
  firmName: string;
  functions: readonly { value: string; label: string }[];
  words: StartWords & { name: string; fn: string; choose: string; found: string; founding: string };
}) {
  const [state, submit, pending] = useActionState(foundAction.bind(null, invitation), { code: null });
  const error = state?.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <form action={submit} className="flex flex-col gap-4">
      <Field name="name" label={words.name} defaultValue={firmName} required minLength={2} maxLength={120} />
      <SelectField name="function" label={words.fn} options={functions} placeholder={words.choose} required />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" disabled={pending}>
        {pending ? words.founding : words.found}
      </Button>
    </form>
  );
}

export function JoinForm({
  invitation,
  words,
}: {
  invitation: string;
  words: StartWords & { join: string; joining: string };
}) {
  const [state, submit, pending] = useActionState(joinAction.bind(null, invitation), { code: null });
  const error = state?.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <form action={submit} className="flex flex-col gap-4">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? words.joining : words.join}
      </Button>
    </form>
  );
}
