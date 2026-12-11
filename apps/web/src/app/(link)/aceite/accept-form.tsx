"use client";

// The yes to the legal texts in force (parity ID-A01): the box the person ticks, then the button that goes on.
import { useActionState } from "react";
import { Button } from "../../../ui/button.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { acceptAction, type AcceptState } from "./actions.ts";

export interface AcceptWords {
  agree: string;
  accept: string;
  accepting: string;
  changed: string;
  failed: string;
}

const FRESH: AcceptState = { code: null };

export function AcceptForm({ next, ids, words }: { next: string; ids: string[]; words: AcceptWords }) {
  const [state, accept, pending] = useActionState(acceptAction.bind(null, next), FRESH);
  return (
    <form action={accept} className="flex flex-col gap-4">
      {ids.map((id) => (
        <input key={id} type="hidden" name="term" value={id} />
      ))}
      <label className="text-text-primary flex cursor-pointer items-start gap-2.5">
        <input type="checkbox" required className="accent-primary mt-0.5 size-5 shrink-0" />
        <span>{words.agree}</span>
      </label>
      {state.code ? (
        <Notice tone={state.code === "terms_changed" ? "warning" : "error"}>
          {state.code === "terms_changed" ? words.changed : words.failed}
        </Notice>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? words.accepting : words.accept}
      </Button>
    </form>
  );
}
