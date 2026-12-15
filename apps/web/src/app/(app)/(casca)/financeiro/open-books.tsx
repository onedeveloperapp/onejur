"use client";

// The books' own setup (FI-003; never a step of the firm's setup): who decides for the firm says the first day of the
// books, then the first account. "Abrir os livros" opens them at once (the chart copied, a cost center per area), and
// the account's step saves it and lands on the books' home; opened books with no account come back to that step. The
// second factor is already the session's (D3).
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field } from "../../../../ui/field.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { SetupWizard, type WizardWords } from "../../../../ui/setup-wizard.tsx";
import { saveAccountAction, openBooksAction } from "./actions.ts";
import { AccountFields, accountFieldsOf, NEW_ACCOUNT, type AccountWords } from "./account-fields.tsx";

export interface OpenWords {
  wizard: WizardWords;
  dayStep: string;
  dayTitle: string;
  dayHint: string;
  dayLabel: string;
  open: string;
  opening: string;
  accountStep: string;
  accountTitle: string;
  accountHint: string;
  saving: string;
  account: AccountWords;
  errors: Record<string, string>;
  failed: string;
}

export function OpenBooks({
  suggested,
  openedOn,
  words,
}: {
  suggested: string;
  /** The first day of books already open (the first step saved): the setup goes on at the first account. */
  openedOn: string | null;
  words: OpenWords;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(openedOn ? 1 : 0);
  const [opened, setOpened] = useState(openedOn !== null);
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const say = (code: string) => words.errors[code] ?? words.failed;
  return (
    <SetupWizard
      index={index}
      onIndexChange={setIndex}
      words={words.wizard}
      steps={[
        {
          key: "dia",
          label: words.dayStep,
          title: words.dayTitle,
          hint: words.dayHint,
          done: opened,
          primaryLabel: words.open,
          busyLabel: words.opening,
          content: (
            <div className="flex flex-col gap-3">
              <Field
                name="first_day"
                type="date"
                label={words.dayLabel}
                defaultValue={openedOn ?? suggested}
                disabled={openedOn !== null}
                required
                error={error?.field === "first_day" ? error.text : null}
              />
            </div>
          ),
          onPrimary: async (form) => {
            if (opened) return true;
            const day = String(new FormData(form).get("first_day") ?? "");
            const result = await openBooksAction(day);
            if (result.code) {
              setError({ field: "first_day", text: say(result.code) });
              return false;
            }
            setError(null);
            setOpened(true);
            return true;
          },
        },
        {
          key: "conta",
          label: words.accountStep,
          title: words.accountTitle,
          hint: words.accountHint,
          busyLabel: words.saving,
          content: (
            <div className="flex flex-col gap-3">
              <AccountFields
                value={NEW_ACCOUNT}
                words={words.account}
                errors={error && error.field !== "first_day" ? { [error.field]: error.text } : {}}
              />
              {error?.field === "_" ? <Notice tone="error">{error.text}</Notice> : null}
            </div>
          ),
          onPrimary: async (form) => {
            const read = accountFieldsOf(new FormData(form));
            if (!read.ok) {
              setError({ field: read.field, text: say(read.field) });
              return false;
            }
            const result = await saveAccountAction(null, read.fields);
            if (result.code) {
              const field = ["kind", "name", "institution", "number_tail", "opening_cents", "days"].includes(
                result.code,
              )
                ? result.code
                : "_";
              setError({ field, text: say(result.code) });
              return false;
            }
            setError(null);
            return true;
          },
        },
      ]}
      onComplete={() => router.refresh()}
    />
  );
}
