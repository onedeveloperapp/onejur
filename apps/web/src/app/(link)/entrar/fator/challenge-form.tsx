"use client";

import { useActionState } from "react";
import { Button } from "../../../../ui/button.tsx";
import { CodeField } from "../../../../ui/code-field.tsx";
import { challengeAction } from "./actions.ts";

export function ChallengeForm({
  next,
  words,
}: {
  next: string;
  words: { code: string; confirm: string; confirming: string; errors: Record<string, string>; failed: string };
}) {
  const [state, submit, pending] = useActionState(challengeAction.bind(null, next), { code: null });
  const error = state?.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <form action={submit} className="flex flex-col gap-4">
      <CodeField label={words.code} error={error} />
      <Button type="submit" disabled={pending}>
        {pending ? words.confirming : words.confirm}
      </Button>
    </form>
  );
}
