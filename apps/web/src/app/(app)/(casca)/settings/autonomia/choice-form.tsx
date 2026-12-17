"use client";

// How OneJur takes one decision, chosen in the side panel (parity IA-019): each mode the decision allows as a card
// with what it means, the share a person checks when OneJur decides and a part is checked, and the button that saves.
// What was saved is said where the person acted; once changed, the panel closes onto the page it was opened from (the
// settings, or the Atendente page), whose line of the decision shows the new choice and says it was saved; opened by
// its own address, the page goes to the settings instead.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { ChoiceCard } from "../../../../../ui/choice-card.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { useKeptForm } from "../../../../../ui/kept-form.ts";
import { SAVED } from "../saved-ids.ts";
import { announceSaved } from "../saved-note.tsx";
import { saveChoiceAction } from "./actions.ts";

type Mode = "auto" | "sampled" | "approval";

export interface ChoiceWords {
  legend: string;
  modes: Record<Mode, { title: string; line: string }>;
  sampleLabel: string;
  sampleHint: string;
  save: string;
  saving: string;
  unchanged: string;
  failed: string;
  errors: Record<string, string>;
}

export function ChoiceForm({
  decision,
  modes,
  mode,
  samplePercent,
  inPanel,
  words,
}: {
  decision: string;
  modes: Mode[];
  mode: Mode;
  samplePercent: number;
  inPanel: boolean;
  words: ChoiceWords;
}) {
  const router = useRouter();
  const { state, pending, form } = useKeptForm(saveChoiceAction, { code: null, done: null });
  const [chosen, setChosen] = useState<Mode>(mode);
  useEffect(() => {
    if (state.done !== "changed") return;
    announceSaved(SAVED.decision(decision));
    if (inPanel) router.back();
    else router.push("/settings/autonomia");
  }, [state.done, inPanel, router, decision]);

  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  return (
    <form {...form} className="flex flex-col gap-4">
      <input type="hidden" name="decision" value={decision} />
      <fieldset className="flex flex-col gap-2.5">
        <legend className="text-text-primary mb-1 text-base font-bold">{words.legend}</legend>
        {modes.map((value) => (
          <ChoiceCard
            key={value}
            name="mode"
            value={value}
            title={words.modes[value].title}
            line={words.modes[value].line}
            checked={chosen === value}
            onChange={() => setChosen(value)}
          />
        ))}
      </fieldset>
      {chosen === "sampled" ? (
        <Field
          name="samplePercent"
          type="number"
          inputMode="numeric"
          min={1}
          max={100}
          step={1}
          label={words.sampleLabel}
          hint={words.sampleHint}
          defaultValue={String(samplePercent)}
          required
          error={state.code === "sample_invalid" ? error : null}
          className="max-w-48"
        />
      ) : null}
      {error && state.code !== "sample_invalid" ? <Notice tone="error">{error}</Notice> : null}
      {state.done === "unchanged" ? <Notice tone="info">{words.unchanged}</Notice> : null}
      <Button type="submit" disabled={pending || state.done === "changed"} className="self-start">
        {pending ? words.saving : words.save}
      </Button>
    </form>
  );
}
