"use client";

// "Decidir" a line of the statement OneJur left to a person (FI-018): the line in front (day, value, memo, account),
// the line it may repeat, and OneJur's suggestion already chosen, said as read by OneJur, which may err. The person says
// what it is: an entry of the firm's chart, the payment of an open bill, an entry already written by hand, or nothing
// in the books; and may keep the words of the memo as a rule of the firm, which OneJur then applies to the other lines.
// What was decided is said in the panel.
import { memoWords } from "@onejur/rules/conciliacao";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { SelectField } from "../../../ui/select-field.tsx";
import { money } from "./money.ts";
import type { LineCandidates } from "./extrato-types.ts";

type As = "entry" | "bill" | "join" | "nothing";
type Kind = "income" | "expense" | "client_money" | "partner";

export interface DecideWords {
  what: string;
  as: Record<As, string>;
  kind: string;
  kinds: Record<Kind, string>;
  category: string;
  center: string;
  none: string;
  counterparty: string;
  bill: string;
  billLine: string;
  entry: string;
  entryLine: string;
  suggestion: string;
  suggestionNone: string;
  mayErr: string;
  repeat: string;
  keepRule: string;
  ruleWords: string;
  ruleHint: string;
  decide: string;
  deciding: string;
  decided: string;
  close: string;
  errors: Record<string, string>;
  failed: string;
}

export interface DecideChoices {
  categories: { id: string; kind: string; name: string }[];
  centers: { id: string; name: string }[];
}

const DAY = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const dayOf = (iso: string) => DAY.format(new Date(`${String(iso).slice(0, 10)}T00:00:00Z`));

/** The kind of an entry a category of the chart makes, for the money's way. */
function kindOf(categoryKind: string | null | undefined, cents: number): Kind {
  if (categoryKind === "client_money") return "client_money";
  if (categoryKind === "partner_in" || categoryKind === "partner_out") return "partner";
  return cents > 0 ? "income" : "expense";
}

/** The words of a memo a rule may keep: its words with no number, the first few. */
function ruleWordsOf(memo: string): string {
  return memoWords(memo)
    .split(" ")
    .filter((word) => word.length > 1 && !/\d/u.test(word))
    .slice(0, 4)
    .join(" ");
}

export function DecideForm({
  candidates,
  choices,
  words,
  decide,
}: {
  candidates: LineCandidates;
  choices: DecideChoices;
  words: DecideWords;
  decide: (fields: Record<string, unknown>) => Promise<{ code: string | null }>;
}) {
  const router = useRouter();
  const { line, suggestion, bills, entries } = candidates;
  const cents = Number(line.cents);
  const firstAs: As = line.repeat_of ? "nothing" : bills.length > 0 && !suggestion?.sure ? "bill" : "entry";
  const [as, setAs] = useState<As>(firstAs);
  const [kind, setKind] = useState<Kind>(kindOf(suggestion?.category_kind, cents));
  const [keep, setKeep] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const fits = (k: string) => (kind === "partner" ? k === (cents > 0 ? "partner_in" : "partner_out") : k === kind);
  const categories = choices.categories.filter((c) => fits(c.kind));
  const options: As[] = [
    "entry",
    ...(bills.length > 0 ? (["bill"] as const) : []),
    ...(entries.length > 0 ? (["join"] as const) : []),
    "nothing",
  ];
  const kinds: Kind[] = cents > 0 ? ["income", "client_money", "partner"] : ["expense", "client_money", "partner"];

  if (done) {
    return (
      <div className="flex flex-col gap-4" role="status">
        <p className="text-text-primary text-base font-semibold">{words.decided}</p>
        <div>
          <Button variant="outline" onClick={() => router.back()}>
            {words.close}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const get = (key: string) => String(data.get(key) ?? "").trim();
        const fields: Record<string, unknown> = {
          line: line.id,
          as,
          kind: as === "entry" ? kind : null,
          categoryId: as === "entry" ? get("category_id") || null : null,
          costCenterId: as === "entry" ? get("cost_center_id") || null : null,
          counterparty: as === "entry" ? get("counterparty") : "",
          billId: as === "bill" ? get("bill_id") || null : null,
          entryId: as === "join" ? get("entry_id") || null : null,
          ruleWords: keep && (as === "entry" || as === "nothing") ? get("rule_words") : "",
        };
        start(async () => {
          const result = await decide(fields);
          if (result.code) {
            setError(words.errors[result.code] ?? words.failed);
            return;
          }
          setError(null);
          setDone(true);
          router.refresh();
        });
      }}
    >
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
        {/* A line with no memo hides its line, never a dash (financeiro-24). */}
        {line.memo ? (
          <>
            <dt className="text-text-muted">{words.what}</dt>
            <dd className="text-text-primary font-semibold break-words">{line.memo}</dd>
          </>
        ) : null}
        <dt className="text-text-muted">{dayOf(line.posted_on)}</dt>
        <dd className="text-text-primary-dark font-bold tabular-nums">
          {money(cents)} <span className="text-text-muted font-normal">· {line.account_name}</span>
        </dd>
      </dl>

      {line.repeat_of ? (
        <p className="bg-warning-tint text-text-primary rounded-md px-3.5 py-3 text-sm">
          {fillTemplate(words.repeat, { day: dayOf(line.repeat_of.posted_on), memo: line.repeat_of.memo })}
        </p>
      ) : null}

      <p className="text-text-secondary-dark text-sm">
        {suggestion?.category_name
          ? fillTemplate(words.suggestion, {
              category: suggestion.category_name,
              who: suggestion.counterparty ?? "",
            })
          : words.suggestionNone}{" "}
        {suggestion ? <span className="text-text-muted">{words.mayErr}</span> : null}
      </p>

      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{words.what}</legend>
        {options.map((option) => (
          <label key={option} className="flex items-center gap-2.5 text-sm font-semibold">
            <input
              type="radio"
              name="as"
              value={option}
              checked={as === option}
              onChange={() => setAs(option)}
              className="size-4"
            />
            {words.as[option]}
          </label>
        ))}
      </fieldset>

      {as === "entry" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="kind"
            label={words.kind}
            value={kind}
            onChange={(event) => setKind(event.target.value as Kind)}
            options={kinds.map((k) => ({ value: k, label: words.kinds[k] }))}
          />
          <SelectField
            key={kind}
            name="category_id"
            label={words.category}
            defaultValue={
              suggestion?.category_id && categories.some((c) => c.id === suggestion.category_id)
                ? suggestion.category_id
                : undefined
            }
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
          />
          <SelectField
            name="cost_center_id"
            label={words.center}
            placeholder={words.none}
            options={choices.centers.map((c) => ({ value: c.id, label: c.name }))}
          />
          <Field
            name="counterparty"
            label={words.counterparty}
            maxLength={120}
            defaultValue={suggestion?.counterparty ?? ""}
          />
        </div>
      ) : null}

      {as === "bill" ? (
        <SelectField
          name="bill_id"
          label={words.bill}
          options={bills.map((b) => ({
            value: b.id,
            label: fillTemplate(words.billLine, {
              who: b.counterparty ?? b.description ?? "",
              value: money(b.rest_cents),
              day: dayOf(b.due_on),
            }),
          }))}
        />
      ) : null}

      {as === "join" ? (
        <SelectField
          name="entry_id"
          label={words.entry}
          options={entries.map((e) => ({
            value: e.id,
            label: fillTemplate(words.entryLine, {
              who: e.counterparty ?? e.description ?? e.category_name ?? "",
              day: dayOf(e.occurred_on),
            }),
          }))}
        />
      ) : null}

      {as === "entry" || as === "nothing" ? (
        <div className="flex flex-col gap-3">
          <label className="flex items-center gap-2.5 text-sm font-semibold">
            <input
              type="checkbox"
              checked={keep}
              onChange={(event) => setKeep(event.target.checked)}
              className="size-4"
            />
            {words.keepRule}
          </label>
          {keep ? (
            <Field
              name="rule_words"
              label={words.ruleWords}
              hint={words.ruleHint}
              maxLength={80}
              defaultValue={ruleWordsOf(line.memo)}
            />
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-text-primary text-sm">
          {error}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? words.deciding : words.decide}
        </Button>
      </div>
    </form>
  );
}
