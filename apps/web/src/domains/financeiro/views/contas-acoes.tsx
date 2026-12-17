"use client";

// The acts of one bill (FI-026 to FI-028, FI-036), each in the bill's panel: the payment or the receipt by hand (the
// whole rest, a part, or a part with the rest let go as a discount; what came above it split into fine and interest,
// now or later, or by the case's fee contract when nobody says, as OneJur's), "Separar multa e juros", the
// renegotiation in parts that add up to what is owed, and whom a bill to receive reminds (OneJur's proposal confirmed
// by a person, a person of the case, one found in Pessoas by a search sent in the request, never in the address), its
// own link of payment, or that it is not to be reminded.
// What came of each act is said in place; a refusal beside its field. Every write goes through the page's actions.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { centsOf, money } from "./money.ts";

type Run = (fields: Record<string, unknown>) => Promise<{ code: string | null }>;

interface CommonWords {
  saving: string;
  failed: string;
  errors: Record<string, string>;
}

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/gu, (whole, name: string) => (name in values ? String(values[name]) : whole));

const plainMoney = (cents: number) => money(cents).replace(/^R\$\s*/u, "");

function Said({ text, error }: { text: string | null; error?: boolean }) {
  if (!text) return null;
  return (
    <p role={error ? "alert" : "status"} className="text-text-primary text-sm">
      {text}
    </p>
  );
}

// ---------- Pay or receive ----------

export interface PayWords extends CommonWords {
  account: string;
  day: string;
  cents: string;
  way: string;
  ways: { whole: string; part: string; discount: string };
  category: string;
  above: string;
  fine: string;
  interest: string;
  byContract: string;
  discount: string;
  save: string;
  saved: string;
}

export function PayForm({
  bill,
  today,
  accounts,
  categories,
  contract,
  words,
  run,
}: {
  bill: { rest_cents: number; has_category: boolean };
  today: string;
  accounts: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  contract: boolean;
  words: PayWords;
  run: Run;
}) {
  const router = useRouter();
  const [way, setWay] = useState<"whole" | "part" | "discount">("whole");
  const [amount, setAmount] = useState(plainMoney(bill.rest_cents));
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const cents = centsOf(amount) ?? 0;
  const above = way === "whole" ? Math.max(cents - bill.rest_cents, 0) : 0;
  const rest = way === "discount" ? Math.max(bill.rest_cents - cents, 0) : 0;
  const said = (field: string) => (error?.field === field ? error.text : null);
  if (saved) return <Said text={words.saved} />;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const get = (key: string) => String(data.get(key) ?? "").trim();
        if (!cents) {
          setError({ field: "cents", text: words.errors.cents ?? words.failed });
          return;
        }
        const fine = get("fine") ? centsOf(get("fine")) : null;
        const interest = get("interest") ? centsOf(get("interest")) : null;
        start(async () => {
          const result = await run({
            account_id: get("account_id"),
            paid_on: get("paid_on"),
            cents,
            way,
            category_id: bill.has_category ? null : get("category_id") || null,
            fine_cents: above > 0 && (fine !== null || interest !== null) ? (fine ?? 0) : null,
            interest_cents: above > 0 && (fine !== null || interest !== null) ? (interest ?? 0) : null,
          });
          if (result.code) {
            const field =
              result.code === "account" || result.code === "day" || result.code === "month_closed"
                ? result.code === "account"
                  ? "account_id"
                  : "paid_on"
                : result.code === "split"
                  ? "fine"
                  : result.code === "category"
                    ? "category_id"
                    : result.code === "cents"
                      ? "cents"
                      : "_";
            setError({ field, text: words.errors[result.code] ?? words.failed });
            return;
          }
          setSaved(true);
          router.refresh();
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="way"
          label={words.way}
          value={way}
          onChange={(event) => setWay(event.target.value as "whole" | "part" | "discount")}
          options={(["whole", "part", "discount"] as const).map((w) => ({ value: w, label: words.ways[w] }))}
        />
        <Field
          name="cents"
          label={words.cents}
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          error={said("cents")}
        />
        <SelectField
          name="account_id"
          label={words.account}
          options={accounts.map((a) => ({ value: a.id, label: a.name }))}
          error={said("account_id")}
        />
        <Field name="paid_on" label={words.day} type="date" defaultValue={today} max={today} error={said("paid_on")} />
        {bill.has_category ? null : (
          <SelectField
            name="category_id"
            label={words.category}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            error={said("category_id")}
          />
        )}
      </div>
      {rest > 0 ? <p className="text-text-muted text-sm">{fill(words.discount, { amount: money(rest) })}</p> : null}
      {above > 0 ? (
        <fieldset className="border-grey-100 flex flex-col gap-3 rounded-lg border p-4">
          <legend className="text-text-primary px-1 text-sm font-semibold">
            {fill(words.above, { amount: money(above) })}
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="fine" label={words.fine} inputMode="decimal" placeholder="0,00" error={said("fine")} />
            <Field name="interest" label={words.interest} inputMode="decimal" placeholder="0,00" />
          </div>
          {contract ? <p className="text-text-muted text-sm">{words.byContract}</p> : null}
        </fieldset>
      ) : null}
      <Said text={error?.field === "_" ? error.text : null} error />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
      </div>
    </form>
  );
}

// ---------- Fine and interest, said after ----------

export interface SplitWords extends CommonWords {
  fine: string;
  interest: string;
  total: string;
  save: string;
  saved: string;
}

export function SplitForm({ payment, words, run }: { payment: { extra_cents: number }; words: SplitWords; run: Run }) {
  const router = useRouter();
  const [fine, setFine] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const fineCents = centsOf(fine) ?? 0;
  const interestCents = Math.max(payment.extra_cents - fineCents, 0);
  if (saved) return <Said text={words.saved} />;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (fineCents > payment.extra_cents) {
          setError(words.errors.split ?? words.failed);
          return;
        }
        start(async () => {
          const result = await run({ fine: fineCents, interest: interestCents });
          if (result.code) {
            setError(words.errors[result.code] ?? words.failed);
            return;
          }
          setSaved(true);
          router.refresh();
        });
      }}
    >
      <p className="text-text-muted text-sm">{fill(words.total, { amount: money(payment.extra_cents) })}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          name="fine"
          label={words.fine}
          inputMode="decimal"
          placeholder="0,00"
          value={fine}
          onChange={(event) => setFine(event.target.value)}
          error={error}
        />
        <Field name="interest" label={words.interest} value={plainMoney(interestCents)} readOnly />
      </div>
      <div>
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
      </div>
    </form>
  );
}

// ---------- Renegotiate ----------

export interface RenegotiateWords extends CommonWords {
  parts: string;
  first: string;
  preview: string;
  part: string;
  reason: string;
  save: string;
  saved: string;
}

/** Equal parts of what is owed, monthly from the first day, the last taking what the division leaves. */
export function partsOf(restCents: number, count: number, first: string): { cents: number; due_on: string }[] {
  if (!(count >= 2) || !first) return [];
  const each = Math.floor(restCents / count);
  return Array.from({ length: count }, (_, at) => {
    const day = new Date(`${first}T12:00:00Z`);
    const wanted = day.getUTCDate();
    day.setUTCDate(1);
    day.setUTCMonth(day.getUTCMonth() + at);
    const last = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate();
    day.setUTCDate(Math.min(wanted, last));
    return { cents: at === count - 1 ? restCents - each * (count - 1) : each, due_on: day.toISOString().slice(0, 10) };
  });
}

export function RenegotiateForm({
  bill,
  today,
  words,
  run,
}: {
  bill: { rest_cents: number };
  today: string;
  words: RenegotiateWords;
  run: Run;
}) {
  const router = useRouter();
  const [count, setCount] = useState(2);
  const [first, setFirst] = useState(today);
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const parts = partsOf(bill.rest_cents, count, first);
  const day = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });
  if (saved) return <Said text={words.saved} />;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
        start(async () => {
          const result = await run({ parts, reason });
          if (result.code) {
            setError({
              field: result.code === "reason" ? "reason" : "_",
              text: words.errors[result.code] ?? words.failed,
            });
            return;
          }
          setSaved(true);
          router.refresh();
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          name="count"
          label={words.parts}
          type="number"
          min={2}
          max={120}
          value={count}
          onChange={(event) => setCount(Math.min(Math.max(Number(event.target.value) || 2, 2), 120))}
        />
        <Field
          name="first"
          label={words.first}
          type="date"
          value={first}
          onChange={(event) => setFirst(event.target.value)}
        />
      </div>
      {parts.length > 0 ? (
        <div className="flex flex-col gap-1">
          <p className="text-text-primary text-sm font-semibold">{words.preview}</p>
          <ul className="text-text-secondary-dark flex flex-col gap-0.5 text-sm tabular-nums">
            {parts.slice(0, 12).map((part, at) => (
              <li key={part.due_on + String(at)}>
                {fill(words.part, {
                  index: at + 1,
                  total: parts.length,
                  amount: money(part.cents),
                  day: day.format(new Date(`${part.due_on}T12:00:00Z`)),
                })}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <TextAreaField
        name="reason"
        label={words.reason}
        minLength={3}
        maxLength={300}
        required
        error={error?.field === "reason" ? error.text : null}
      />
      <Said text={error?.field === "_" ? error.text : null} error />
      <div>
        <Button type="submit" disabled={pending || parts.length === 0}>
          {pending ? words.saving : words.save}
        </Button>
      </div>
    </form>
  );
}

// ---------- Whom a bill reminds ----------

export interface ReminderWords extends CommonWords {
  proposal: string;
  confirm: string;
  choose: string;
  chosen: string;
  caseClient: string;
  link: string;
  linkHint: string;
  saveLink: string;
  offReason: string;
  offSave: string;
  on: string;
  saved: string;
  search: string;
  searchAct: string;
  noneFound: string;
}

export function ReminderForm({
  reminder,
  choices,
  words,
  run,
  find,
}: {
  reminder: {
    personId: string | null;
    proposal: { person_id: string; name: string } | null;
    payLink: string | null;
    off: boolean;
  };
  /** The people of the case, to choose among with those found in Pessoas. */
  choices: { person_id: string; name: string }[];
  words: ReminderWords;
  run: Run;
  /** Pessoas searched by name, the name sent in the request. */
  find: (query: string) => Promise<{ person_id: string; name: string }[]>;
}) {
  const router = useRouter();
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [found, setFound] = useState<{ person_id: string; name: string }[] | null>(null);
  const [pending, start] = useTransition();
  const [searching, startSearch] = useTransition();
  const all = [...choices, ...(found ?? []).filter((f) => !choices.some((c) => c.person_id === f.person_id))];
  const act = (fields: Record<string, unknown>) =>
    start(async () => {
      const result = await run(fields);
      setSaid(
        result.code
          ? { text: words.errors[result.code] ?? words.failed, error: true }
          : { text: words.saved, error: false },
      );
      if (!result.code) router.refresh();
    });
  return (
    <div className="flex flex-col gap-4">
      {reminder.proposal && !reminder.personId ? (
        <div className="border-grey-100 bg-grey-25 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
          <p className="text-text-primary text-sm">{fill(words.proposal, { name: reminder.proposal.name })}</p>
          <Button size="sm" disabled={pending} onClick={() => act({ person_id: reminder.proposal?.person_id ?? null })}>
            {words.confirm}
          </Button>
        </div>
      ) : null}
      <form
        role="search"
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const query = String(new FormData(event.currentTarget).get("pessoa") ?? "").trim();
          startSearch(async () => setFound(query ? await find(query) : null));
        }}
      >
        <Field name="pessoa" type="search" label={words.search} maxLength={80} className="min-w-56 flex-1" />
        <Button type="submit" variant="outline" size="sm" disabled={searching}>
          {words.searchAct}
        </Button>
        {found !== null && found.length === 0 ? (
          <p role="status" className="text-text-muted w-full text-sm">
            {words.noneFound}
          </p>
        ) : null}
      </form>
      {all.length > 0 ? (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const person = String(new FormData(event.currentTarget).get("person_id") ?? "");
            act({ person_id: person || null });
          }}
        >
          <SelectField
            name="person_id"
            label={words.choose}
            placeholder={words.caseClient}
            defaultValue={reminder.personId ?? ""}
            options={all.map((c) => ({ value: c.person_id, label: c.name }))}
            className="min-w-56 flex-1"
          />
          <Button type="submit" variant="outline" size="sm" disabled={pending}>
            {words.chosen}
          </Button>
        </form>
      ) : null}
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const link = String(new FormData(event.currentTarget).get("pay_link") ?? "").trim();
          act({ pay_link: link || null });
        }}
      >
        <Field
          name="pay_link"
          label={words.link}
          hint={words.linkHint}
          type="url"
          inputMode="url"
          defaultValue={reminder.payLink ?? ""}
          className="min-w-56 flex-1"
        />
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {words.saveLink}
        </Button>
      </form>
      {reminder.off ? (
        <div>
          <Button variant="outline" size="sm" disabled={pending} onClick={() => act({ remind: true })}>
            {words.on}
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
            act({ remind: false, reason });
          }}
        >
          <TextAreaField name="reason" label={words.offReason} minLength={3} maxLength={300} required rows={2} />
          <div>
            <Button type="submit" variant="outline" size="sm" disabled={pending}>
              {words.offSave}
            </Button>
          </div>
        </form>
      )}
      {said ? <Said text={said.text} error={said.error} /> : null}
    </div>
  );
}
