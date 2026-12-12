"use client";

// A person's word about the firm's marketing (parity CA-099), on their page: registered by anyone of the firm, with how
// the person said it, or wanted again. The notices about their own cases never stop for it.
import { useActionState, useState } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { setMarketingAction, type MarketingState } from "../actions.ts";

export interface MarketingWords {
  register: string;
  how: string;
  options: { value: string; label: string }[];
  confirm: string;
  back: string;
  again: string;
  errors: Record<string, string>;
  failed: string;
}

export function MarketingAct({ person, off, words }: { person: string; off: boolean; words: MarketingWords }) {
  const [asking, setAsking] = useState(false);
  const [state, act, pending] = useActionState<MarketingState, FormData>(setMarketingAction, {
    code: null,
    done: false,
  });
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  if (off) {
    return (
      <form action={act} className="flex flex-col gap-2">
        <input type="hidden" name="person" value={person} />
        <input type="hidden" name="off" value="0" />
        <div>
          <Button type="submit" variant="text" size="sm" disabled={pending}>
            {words.again}
          </Button>
        </div>
        {error ? <p className="text-text-primary m-0 text-sm">{error}</p> : null}
      </form>
    );
  }
  if (!asking) {
    return (
      <div>
        <Button variant="text" size="sm" onClick={() => setAsking(true)}>
          {words.register}
        </Button>
      </div>
    );
  }
  return (
    <form action={act} className="flex flex-col gap-3">
      <input type="hidden" name="person" value={person} />
      <input type="hidden" name="off" value="1" />
      <SelectField name="how" label={words.how} options={words.options} required defaultValue="" placeholder=" " />
      {error ? (
        <p role="alert" className="text-text-primary m-0 flex items-center gap-2 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {words.confirm}
        </Button>
        <Button variant="text" size="sm" disabled={pending} onClick={() => setAsking(false)}>
          {words.back}
        </Button>
      </div>
    </form>
  );
}
