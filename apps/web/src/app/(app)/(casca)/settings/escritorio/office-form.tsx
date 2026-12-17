"use client";

// The firm's name and office in the side panel (parity ID-021 to ID-023). Each refusal is said at its field. Once
// saved, which also confirms what OneJur read, the panel closes onto the page, which shows the new data and says on the
// firm's card that it was saved; opened by its own address, the page goes there instead.
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { useKeptForm } from "../../../../../ui/kept-form.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import { SAVED } from "../saved-ids.ts";
import { announceSaved } from "../saved-note.tsx";
import { saveOfficeAction } from "./actions.ts";
import {
  OFFICE_FIELD_OF,
  OfficeFields,
  type OfficeFieldsWords,
  type OfficeReadGroup,
  type OfficeValues,
} from "./office-fields.tsx";

export interface OfficeWords {
  fields: OfficeFieldsWords;
  save: string;
  saving: string;
  failed: string;
  errors: Record<string, string>;
}

export function OfficeForm({
  values,
  read,
  ufs,
  inPanel,
  words,
}: {
  values: OfficeValues;
  read: readonly OfficeReadGroup[];
  ufs: { value: string; label: string }[];
  inPanel: boolean;
  words: OfficeWords;
}) {
  const router = useRouter();
  const { state, pending, form } = useKeptForm(saveOfficeAction, { code: null, done: false });
  useEffect(() => {
    if (!state.done) return;
    announceSaved(SAVED.office);
    if (inPanel) router.back();
    else router.push("/settings/escritorio");
  }, [state.done, inPanel, router]);

  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const at = state.code ? OFFICE_FIELD_OF[state.code] : undefined;
  return (
    <form {...form} className="flex flex-col gap-4">
      <OfficeFields
        values={values}
        read={read}
        ufs={ufs}
        words={words.fields}
        errorAt={(field) => (at === field ? error : null)}
      />
      {error && !at ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" disabled={pending || state.done} className="self-start">
        {pending ? words.saving : words.save}
      </Button>
    </form>
  );
}
