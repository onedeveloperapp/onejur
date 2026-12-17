"use client";

// A new entry by hand (FI-007; the exception: OneJur enters the statements' lines by itself): the kind (an income, an
// expense, a client's money or a partner's coming in or going out, a transfer between two accounts of the firm), the
// account, the value, the day of the cash and the month of the competence, the category of the kind's sort, the cost
// center, who and what. Saved, it says so in place and is ready for the next one; a refusal is said beside its field.
// An income or an expense opens on its receipt (FI-010): OneJur reads the value, the day, who and the category, each
// field marked "Lido do documento" until somebody writes over it, and the receipt stays with the entry. A reading
// writes only the fields it read: the account and the center chosen before it stay (the review of 2026-12-17,
// financeiro-3); only a saved entry clears the whole form for the next one.
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { centsOf } from "../../../../../../domains/financeiro/client.ts";
import {
  BooksDocument,
  entryFromReading,
  type BooksDocumentWords,
} from "../../../../../../domains/financeiro/client.contas.ts";
import type { ReadDocumentActions } from "../../../../../../ui/read-document.tsx";
import { Button } from "../../../../../../ui/button.tsx";
import { Field } from "../../../../../../ui/field.tsx";
import { SelectField } from "../../../../../../ui/select-field.tsx";
import { saveEntryAction } from "../../actions.ts";

type Kind = "income" | "expense" | "client_money" | "partner" | "transfer";

export interface EntryFormWords {
  kind: string;
  kinds: Record<Kind, string>;
  way: string;
  ways: { in: string; out: string };
  account: string;
  from: string;
  to: string;
  cents: string;
  day: string;
  competence: string;
  competenceHint: string;
  category: string;
  center: string;
  none: string;
  counterparty: string;
  description: string;
  save: string;
  saving: string;
  saved: string;
  clientLine: string;
  readMark: string;
  errors: Record<string, string>;
  failed: string;
}

/** The reading of a receipt: its words and the actions of each way of the money. */
export interface EntryDocument {
  words: BooksDocumentWords;
  pay: ReadDocumentActions;
  receive: ReadDocumentActions;
}

const SHOWN = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface EntryChoices {
  accounts: { id: string; name: string }[];
  categories: { id: string; kind: string; name: string }[];
  centers: { id: string; name: string }[];
}

const FIELD_OF: Record<string, string> = {
  account: "account_id",
  to_account: "to_account_id",
  cents: "cents",
  day: "occurred_on",
  category: "category_id",
  cost_center: "cost_center_id",
  way: "way",
  kind: "kind",
  month_closed: "occurred_on",
  text: "counterparty",
};

export function EntryForm({
  preset,
  today,
  choices,
  words,
  document,
}: {
  preset: Kind;
  today: string;
  choices: EntryChoices;
  words: EntryFormWords;
  document?: EntryDocument;
}) {
  const [kind, setKind] = useState<Kind>(preset);
  const [way, setWay] = useState<"in" | "out">("in");
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  // What the receipt filled: the values the fields open on, which of them were read, and the file kept with the entry.
  const [filled, setFilled] = useState<{
    values: Record<string, string>;
    marks: string[];
    fileId: string | null;
    round: number;
  }>({ values: {}, marks: [], fileId: null, round: 0 });
  // A saved entry clears the form; a reading writes its values into the fields it read, and nothing else.
  const [cleared, setCleared] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const applied = useRef(0);
  useEffect(() => {
    if (filled.round === applied.current) return;
    applied.current = filled.round;
    const form = formRef.current;
    if (!form) return;
    for (const [name, value] of Object.entries(filled.values)) {
      const field = form.elements.namedItem(name);
      if (
        field instanceof HTMLInputElement ||
        field instanceof HTMLSelectElement ||
        field instanceof HTMLTextAreaElement
      ) {
        field.value = value;
      }
    }
  }, [filled]);
  const mark = (name: string) => (filled.marks.includes(name) ? words.readMark : undefined);
  const unmark = (event: FormEvent<HTMLFormElement>) => {
    const name = (event.target as HTMLInputElement).name;
    if (name && filled.marks.includes(name)) {
      setFilled((f) => ({ ...f, marks: f.marks.filter((m) => m !== name) }));
    }
  };
  const categories = choices.categories.filter((c) =>
    kind === "partner" ? c.kind === (way === "in" ? "partner_in" : "partner_out") : c.kind === kind,
  );
  const said = (field: string) => (error?.field === field ? error.text : null);
  return (
    <form
      ref={formRef}
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const get = (key: string) => String(data.get(key) ?? "").trim();
        const cents = centsOf(get("cents"));
        if (!cents) {
          setError({ field: "cents", text: words.errors.cents ?? words.failed });
          return;
        }
        const month = get("competence");
        const fields = {
          kind,
          way: kind === "client_money" || kind === "partner" ? way : null,
          account_id: get("account_id"),
          to_account_id: kind === "transfer" ? get("to_account_id") || null : null,
          cents,
          occurred_on: get("occurred_on"),
          competence_on: month ? `${month}-01` : null,
          category_id: kind === "transfer" ? null : get("category_id") || null,
          cost_center_id: kind === "transfer" ? null : get("cost_center_id") || null,
          counterparty: kind === "transfer" ? "" : get("counterparty"),
          description: get("description"),
          file_id: kind === "income" || kind === "expense" ? filled.fileId : null,
        };
        start(async () => {
          const result = await saveEntryAction(fields);
          if (result.code) {
            const field = result.code === "invalid" ? (result.fields?.[0] ?? "_") : (FIELD_OF[result.code] ?? "_");
            setError({ field, text: words.errors[result.code] ?? words.failed });
            setSaved(false);
            return;
          }
          setError(null);
          setSaved(true);
          form.reset();
          setFilled((f) => ({ values: {}, marks: [], fileId: null, round: f.round }));
          setCleared((c) => c + 1);
        });
      }}
      onInput={unmark}
    >
      {document && (kind === "income" || kind === "expense") ? (
        <BooksDocument
          key={kind}
          actions={kind === "expense" ? document.pay : document.receive}
          words={document.words}
          onRead={(read, fileId) => {
            const entry = entryFromReading(read);
            const values: Record<string, string> = {};
            if (entry.cents) values.cents = SHOWN.format(entry.cents / 100);
            if (entry.occurred_on && entry.occurred_on <= today) values.occurred_on = entry.occurred_on;
            if (entry.competence) values.competence = entry.competence;
            if (entry.counterparty) values.counterparty = entry.counterparty;
            if (entry.description) values.description = entry.description;
            if (entry.category_id && categories.some((c) => c.id === entry.category_id)) {
              values.category_id = entry.category_id;
            }
            setFilled((f) => ({ values, marks: Object.keys(values), fileId, round: f.round + 1 }));
            setSaved(false);
          }}
        />
      ) : null}
      <div key={cleared} className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="kind"
          label={words.kind}
          value={kind}
          onChange={(event) => {
            setKind(event.target.value as Kind);
            setSaved(false);
          }}
          options={(["income", "expense", "client_money", "partner", "transfer"] as const).map((k) => ({
            value: k,
            label: words.kinds[k],
          }))}
        />
        {kind === "client_money" || kind === "partner" ? (
          <SelectField
            name="way"
            label={words.way}
            value={way}
            onChange={(event) => setWay(event.target.value as "in" | "out")}
            options={[
              { value: "in", label: words.ways.in },
              { value: "out", label: words.ways.out },
            ]}
            error={said("way")}
          />
        ) : null}
        <SelectField
          name="account_id"
          label={kind === "transfer" ? words.from : words.account}
          options={choices.accounts.map((a) => ({ value: a.id, label: a.name }))}
          error={said("account_id")}
        />
        {kind === "transfer" ? (
          <SelectField
            name="to_account_id"
            label={words.to}
            options={choices.accounts.map((a) => ({ value: a.id, label: a.name }))}
            defaultValue={choices.accounts[1]?.id}
            error={said("to_account_id")}
          />
        ) : null}
        <Field
          name="cents"
          label={words.cents}
          inputMode="decimal"
          placeholder="0,00"
          required
          defaultValue={filled.values.cents}
          hint={mark("cents")}
          error={said("cents")}
        />
        <Field
          name="occurred_on"
          label={words.day}
          type="date"
          defaultValue={filled.values.occurred_on ?? today}
          max={today}
          required
          hint={mark("occurred_on")}
          error={said("occurred_on")}
        />
        {kind === "transfer" ? null : (
          <>
            <Field
              name="competence"
              label={words.competence}
              hint={mark("competence") ?? words.competenceHint}
              type="month"
              defaultValue={filled.values.competence}
              error={said("competence_on")}
            />
            <SelectField
              key={`${kind}-${way}`}
              name="category_id"
              label={words.category}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              defaultValue={filled.values.category_id}
              hint={mark("category_id")}
              error={said("category_id")}
            />
            <SelectField
              name="cost_center_id"
              label={words.center}
              placeholder={words.none}
              options={choices.centers.map((c) => ({ value: c.id, label: c.name }))}
              error={said("cost_center_id")}
            />
            <Field
              name="counterparty"
              label={words.counterparty}
              maxLength={120}
              defaultValue={filled.values.counterparty}
              hint={mark("counterparty")}
              error={said("counterparty")}
            />
          </>
        )}
        <Field
          name="description"
          label={words.description}
          maxLength={300}
          className="sm:col-span-2"
          defaultValue={filled.values.description}
          hint={mark("description")}
          error={said("description")}
        />
      </div>
      {kind === "client_money" ? <p className="text-text-muted text-sm">{words.clientLine}</p> : null}
      {error?.field === "_" ? (
        <p role="alert" className="text-text-primary text-sm">
          {error.text}
        </p>
      ) : null}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        {saved ? (
          <span role="status" className="text-text-muted text-sm">
            {words.saved}
          </span>
        ) : null}
      </div>
    </form>
  );
}
