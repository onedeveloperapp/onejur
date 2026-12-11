"use client";

// The form of a notice to every firm (parity OP-027): a new one, cleared once published, or the one chosen in the
// list. Each refusal is said at its field, and what was typed stays.
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { useKeptForm } from "../../../../ui/kept-form.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import { saveAnnouncementAction, type AnnouncementState } from "./actions.ts";

export interface AnnouncementValues {
  id: string;
  title: string;
  body: string;
  level: string;
  link: string;
  /** The day and hour of Brasília, YYYY-MM-DDTHH:MM, or "". */
  starts: string;
  ends: string;
}

export interface AnnouncementFormWords {
  title: string;
  body: string;
  bodyHint: string;
  level: string;
  levels: { value: string; label: string }[];
  link: string;
  linkHint: string;
  starts: string;
  startsHint: string;
  ends: string;
  endsHint: string;
  save: string;
  saving: string;
  outcomes: { published: string; saved: string };
  failed: string;
  errors: Record<string, string>;
}

const FRESH: AnnouncementState = { code: null, outcome: null };

const FIELD_OF: Record<string, string> = {
  title_invalid: "title",
  body_invalid: "body",
  link_invalid: "link",
  starts_invalid: "starts",
  ends_invalid: "ends",
};

export function AnnouncementForm({ values, words }: { values: AnnouncementValues; words: AnnouncementFormWords }) {
  const { state, pending, form } = useKeptForm(saveAnnouncementAction, FRESH, (done) => done.outcome === "published");
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const at = state.code ? FIELD_OF[state.code] : undefined;
  const errorAt = (field: string) => (at === field ? error : null);
  return (
    <form {...form} className="flex flex-col gap-4">
      <input type="hidden" name="announcement" value={values.id} />
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <Field
          name="title"
          label={words.title}
          defaultValue={values.title}
          required
          minLength={3}
          maxLength={80}
          error={errorAt("title")}
        />
        <SelectField name="level" label={words.level} defaultValue={values.level} options={words.levels} />
      </div>
      <TextAreaField
        name="body"
        label={words.body}
        hint={words.bodyHint}
        defaultValue={values.body}
        maxLength={400}
        rows={3}
        error={errorAt("body")}
      />
      <Field
        name="link"
        label={words.link}
        hint={words.linkHint}
        defaultValue={values.link}
        maxLength={300}
        error={errorAt("link")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          name="starts"
          type="datetime-local"
          label={words.starts}
          hint={words.startsHint}
          defaultValue={values.starts}
          error={errorAt("starts")}
        />
        <Field
          name="ends"
          type="datetime-local"
          label={words.ends}
          hint={words.endsHint}
          defaultValue={values.ends}
          error={errorAt("ends")}
        />
      </div>
      {error && !at ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        {state.outcome && !pending ? (
          <span role="status" className="text-text-muted text-sm">
            {words.outcomes[state.outcome]}
          </span>
        ) : null}
      </div>
    </form>
  );
}
