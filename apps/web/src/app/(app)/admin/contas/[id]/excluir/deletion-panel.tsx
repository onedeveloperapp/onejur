"use client";

// The steps of deleting an account (parity OP-016), on one page: what goes with it, why it is refused when it is, the
// e-mail typed again with the reason, and the outcome said in place. The outcome stays on screen after the page is
// read again with no account to show, since the state lives here.
import type { ReactNode } from "react";
import { Button, ButtonLink } from "../../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../../ui/card.tsx";
import { EmptyState } from "../../../../../../ui/empty-state.tsx";
import { Field } from "../../../../../../ui/field.tsx";
import { useKeptForm } from "../../../../../../ui/kept-form.ts";
import { Notice } from "../../../../../../ui/notice.tsx";
import { TextAreaField } from "../../../../../../ui/text-area-field.tsx";
import { deleteAccountAction, type DeletionState } from "./actions.ts";

export interface DeletionWords {
  person: string;
  what: string;
  keeps: string;
  confirm: string;
  email: string;
  emailHint: string;
  reason: string;
  reasonHint: string;
  submit: string;
  deleting: string;
  goneTitle: string;
  goneLine: string;
  doneTitle: string;
  /** What became of the firm, by the outcome, and the files that go by the queue ({count}). */
  doneFirm: Record<"deleted" | "kept" | "none", string>;
  doneFiles: string;
  doneFilesOne: string;
  back: string;
  failed: string;
  errors: Record<string, string>;
}

const FIELD_OF: Record<string, string> = { email_mismatch: "email", reason_invalid: "reason" };

export function DeletionPanel({
  user,
  facts,
  goes,
  refusal,
  back,
  icons,
  words,
}: {
  user: string;
  /** The account's lines (name, e-mail, dates), or null when it does not exist. */
  facts: string[] | null;
  /** What goes with the account. */
  goes: string[];
  /** Why the deletion is refused, when it is. */
  refusal: string | null;
  back: string;
  icons: { gone: ReactNode; done: ReactNode };
  words: DeletionWords;
}) {
  const { state, pending, form } = useKeptForm<DeletionState>(deleteAccountAction.bind(null, user), {
    code: null,
    done: null,
  });
  const backLink = (
    <ButtonLink href={back} variant="outline">
      {words.back}
    </ButtonLink>
  );
  if (state.done) {
    const { firm, files } = state.done;
    const filesLine =
      files === 0 ? "" : files === 1 ? words.doneFilesOne : words.doneFiles.replace("{count}", String(files));
    return (
      <Card>
        <EmptyState
          icon={icons.done}
          title={words.doneTitle}
          line={[words.doneFirm[firm], filesLine].filter(Boolean).join(" ")}
          action={backLink}
        />
      </Card>
    );
  }
  if (!facts) {
    return (
      <Card>
        <EmptyState icon={icons.gone} title={words.goneTitle} line={words.goneLine} action={backLink} />
      </Card>
    );
  }
  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const at = state.code ? FIELD_OF[state.code] : undefined;
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardTitle>{words.person}</CardTitle>
          <ul className="text-text-secondary-dark flex flex-col gap-1 text-sm">
            {facts.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardTitle>{words.what}</CardTitle>
          <ul className="text-text-secondary-dark flex list-disc flex-col gap-1.5 pl-5 text-sm">
            {goes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="text-text-muted text-sm">{words.keeps}</p>
        </Card>
      </div>
      {refusal ? (
        <Notice tone="warning">
          <span className="flex flex-col items-start gap-3">
            {refusal}
            {backLink}
          </span>
        </Notice>
      ) : (
        <Card>
          <CardTitle>{words.confirm}</CardTitle>
          <form {...form} className="flex flex-col gap-4">
            <Field
              name="email"
              type="email"
              label={words.email}
              hint={words.emailHint}
              autoComplete="off"
              required
              maxLength={254}
              error={at === "email" ? error : null}
            />
            <TextAreaField
              name="reason"
              label={words.reason}
              hint={words.reasonHint}
              required
              minLength={8}
              maxLength={500}
              rows={3}
              error={at === "reason" ? error : null}
            />
            {error && !at ? <Notice tone="error">{error}</Notice> : null}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={pending}>
                {pending ? words.deleting : words.submit}
              </Button>
              {backLink}
            </div>
          </form>
        </Card>
      )}
    </>
  );
}
