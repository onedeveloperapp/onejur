"use client";

// "Nova conta" (FI-023, FI-024, FI-028; the product rule that a registration starts from documents): it opens on the
// document, which OneJur reads and fills the form from, each field marked "Lido do documento" until the person writes
// over it; the typed line, checked here by the rule (its value and due day filled, a line that does not check said at
// once), and "Preencher à mão" are the other ways in. A bill to pay or to receive, its value, its due day and month,
// who and what, the category and the center, the typed line, and how many months it repeats. Saved, the list opens on
// the bill's view and says so. The same form edits a bill while nothing of it was paid.
import { readBoleto } from "@onejur/rules/boleto";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Chip } from "../../../ui/chip.tsx";
import { Field } from "../../../ui/field.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { BooksDocument, type BooksDocumentWords, type BooksReading } from "./contas-documento.tsx";
import { centsOf, money } from "./money.ts";
import type { ReadDocumentActions } from "../../../ui/read-document.tsx";

type Direction = "pay" | "receive";
type Way = "document" | "line" | "hand";
type FieldName = "counterparty" | "description" | "cents" | "due_on" | "competence" | "category_id";

export interface NewBillWords {
  direction: string;
  directions: Record<Direction, string>;
  ways: Record<Way, string>;
  line: string;
  lineHint: string;
  lineOk: string;
  lineWrong: string;
  counterparty: Record<Direction, string>;
  description: string;
  cents: string;
  due: string;
  competence: string;
  competenceHint: string;
  category: string;
  center: string;
  none: string;
  repeat: string;
  repeatHint: string;
  readMark: string;
  save: string;
  saving: string;
  errors: Record<string, string>;
  failed: string;
  document: BooksDocumentWords;
}

export interface NewBillChoices {
  categories: { id: string; kind: string; name: string }[];
  centers: { id: string; name: string }[];
}

export interface NewBillInitial {
  id: string;
  direction: Direction;
  counterparty: string | null;
  description: string | null;
  cents: number;
  due_on: string;
  competence_on: string;
  category_id: string | null;
  cost_center_id: string | null;
  typed_line: string | null;
  barcode: string | null;
}

export interface NewBillActions {
  /** One per way of the money: the reading is asked for what the bill is. */
  read: Record<Direction, ReadDocumentActions>;
  save: (input: {
    id: string | null;
    fields: Record<string, unknown>;
  }) => Promise<{ code: string | null; ids: string[] }>;
}

const FIELD_OF: Record<string, string> = {
  cents: "cents",
  due_on: "due_on",
  category: "category_id",
  cost_center: "category_id",
  typed_line: "line",
  counterparty: "counterparty",
  text: "description",
  file: "_",
  repeat: "repeat",
};

const KINDS: Record<Direction, readonly string[]> = {
  pay: ["expense", "partner_out"],
  receive: ["income", "partner_in"],
};

export function NewBillForm({
  preset,
  today,
  initial,
  choices,
  words,
  actions,
}: {
  preset: Direction;
  today: string;
  initial: NewBillInitial | null;
  choices: NewBillChoices;
  words: NewBillWords;
  actions: NewBillActions;
}) {
  const router = useRouter();
  const [direction, setDirection] = useState<Direction>(initial?.direction ?? preset);
  const [way, setWay] = useState<Way>(initial ? "hand" : "document");
  const [values, setValues] = useState<Record<FieldName, string>>({
    counterparty: initial?.counterparty ?? "",
    description: initial?.description ?? "",
    cents: initial ? money(initial.cents).replace(/^R\$\s*/u, "") : "",
    due_on: initial?.due_on.slice(0, 10) ?? "",
    competence: initial?.competence_on.slice(0, 7) ?? "",
    category_id: initial?.category_id ?? "",
  });
  const [read, setRead] = useState<Set<FieldName>>(new Set());
  const [line, setLine] = useState<{ digits: string; barcode: string | null; ok: boolean | null }>({
    digits: initial?.typed_line ?? "",
    barcode: initial?.barcode ?? null,
    ok: initial?.typed_line ? true : null,
  });
  const [fileId, setFileId] = useState<string | null>(null);
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [pending, start] = useTransition();
  const categories = choices.categories.filter((c) => KINDS[direction].includes(c.kind));
  const said = (field: string) => (error?.field === field ? error.text : null);

  const put = (field: FieldName, value: string, byReading = false) => {
    setValues((current) => ({ ...current, [field]: value }));
    setRead((current) => {
      const next = new Set(current);
      if (byReading) next.add(field);
      else next.delete(field);
      return next;
    });
  };
  const mark = (field: FieldName) => (read.has(field) ? <Chip tone="primary">{words.readMark}</Chip> : null);

  const fromReading = (reading: BooksReading, file: string) => {
    setFileId(file);
    if (reading.counterparty) put("counterparty", reading.counterparty, true);
    if (reading.description) put("description", reading.description, true);
    if (reading.cents) put("cents", money(reading.cents).replace(/^R\$\s*/u, ""), true);
    if (reading.dueOn) put("due_on", reading.dueOn, true);
    if (reading.competence) put("competence", reading.competence, true);
    if (reading.categoryId && categories.some((c) => c.id === reading.categoryId)) {
      put("category_id", reading.categoryId, true);
    }
    if (reading.typedLine) setLine({ digits: reading.typedLine, barcode: reading.barcode, ok: true });
  };

  const readLine = (typed: string) => {
    const digits = typed.replace(/\D/gu, "");
    if (digits.length < 44) {
      setLine({ digits, barcode: null, ok: null });
      return;
    }
    const checked = readBoleto(digits, today);
    if (!checked.ok) {
      setLine({ digits, barcode: null, ok: false });
      return;
    }
    setLine({ digits, barcode: checked.boleto.barcode, ok: true });
    if (checked.boleto.cents) put("cents", money(checked.boleto.cents).replace(/^R\$\s*/u, ""), true);
    if (checked.boleto.dueOn) put("due_on", checked.boleto.dueOn, true);
  };

  const fields = way === "hand" || initial || fileId || line.ok;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const cents = centsOf(values.cents);
        if (!cents) {
          setError({ field: "cents", text: words.errors.cents ?? words.failed });
          return;
        }
        const repeat = Number(data.get("repeat") ?? 1) || 1;
        const typed = line.ok ? line.digits : null;
        const input = {
          id: initial?.id ?? null,
          fields: {
            direction,
            counterparty: values.counterparty,
            description: values.description,
            cents,
            due_on: values.due_on,
            competence_on: values.competence ? `${values.competence}-01` : null,
            category_id: values.category_id || null,
            cost_center_id: String(data.get("cost_center_id") ?? "") || null,
            typed_line: typed && typed.length !== 44 ? typed : null,
            barcode: line.ok ? line.barcode : null,
            file_id: fileId,
            repeat: initial ? 1 : Math.min(Math.max(repeat, 1), 120),
          },
        };
        start(async () => {
          const result = await actions.save(input);
          if (result.code) {
            setError({ field: FIELD_OF[result.code] ?? "_", text: words.errors[result.code] ?? words.failed });
            return;
          }
          setError(null);
          const view = direction === "pay" ? "pagar" : "receber";
          router.replace(`/financeiro/contas?ver=${view}&salva=${result.ids.length}`);
          router.refresh();
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="direction"
          label={words.direction}
          value={direction}
          onChange={(event) => setDirection(event.target.value as Direction)}
          options={(["pay", "receive"] as const).map((d) => ({ value: d, label: words.directions[d] }))}
        />
      </div>
      {initial ? null : (
        <div role="group" aria-label={words.ways.document} className="flex flex-wrap gap-2">
          {(["document", "line", "hand"] as const).map((w) => (
            <Button
              key={w}
              variant={way === w ? "primary" : "outline"}
              size="sm"
              aria-pressed={way === w}
              onClick={() => setWay(w)}
            >
              {words.ways[w]}
            </Button>
          ))}
        </div>
      )}
      {way === "document" && !initial ? (
        <BooksDocument actions={actions.read[direction]} words={words.document} onRead={fromReading} />
      ) : null}
      {way === "line" || line.digits ? (
        <div className="flex flex-col gap-1.5">
          <Field
            name="line"
            label={words.line}
            hint={words.lineHint}
            inputMode="numeric"
            value={line.digits}
            onChange={(event) => readLine(event.target.value)}
            error={said("line") ?? (line.ok === false ? words.lineWrong : null)}
          />
          {line.ok ? (
            <p role="status" className="text-text-muted text-sm">
              {words.lineOk}
            </p>
          ) : null}
        </div>
      ) : null}
      {fields ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Field
              name="counterparty"
              label={words.counterparty[direction]}
              maxLength={120}
              value={values.counterparty}
              onChange={(event) => put("counterparty", event.target.value)}
              error={said("counterparty")}
            />
            {mark("counterparty")}
          </div>
          <div className="flex flex-col gap-1">
            <Field
              name="cents"
              label={words.cents}
              inputMode="decimal"
              placeholder="0,00"
              required
              value={values.cents}
              onChange={(event) => put("cents", event.target.value)}
              error={said("cents")}
            />
            {mark("cents")}
          </div>
          <div className="flex flex-col gap-1">
            <Field
              name="due_on"
              label={words.due}
              type="date"
              required
              value={values.due_on}
              onChange={(event) => put("due_on", event.target.value)}
              error={said("due_on")}
            />
            {mark("due_on")}
          </div>
          <div className="flex flex-col gap-1">
            <Field
              name="competence"
              label={words.competence}
              hint={words.competenceHint}
              type="month"
              value={values.competence}
              onChange={(event) => put("competence", event.target.value)}
            />
            {mark("competence")}
          </div>
          <div className="flex flex-col gap-1">
            <SelectField
              key={direction}
              name="category_id"
              label={words.category}
              placeholder={words.none}
              value={values.category_id}
              onChange={(event) => put("category_id", event.target.value)}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              error={said("category_id")}
            />
            {mark("category_id")}
          </div>
          <SelectField
            name="cost_center_id"
            label={words.center}
            placeholder={words.none}
            defaultValue={initial?.cost_center_id ?? ""}
            options={choices.centers.map((c) => ({ value: c.id, label: c.name }))}
          />
          <div className="flex flex-col gap-1 sm:col-span-2">
            <Field
              name="description"
              label={words.description}
              maxLength={300}
              value={values.description}
              onChange={(event) => put("description", event.target.value)}
              error={said("description")}
            />
            {mark("description")}
          </div>
          {initial ? null : (
            <Field
              name="repeat"
              label={words.repeat}
              hint={words.repeatHint}
              type="number"
              min={1}
              max={120}
              defaultValue={1}
              error={said("repeat")}
            />
          )}
        </div>
      ) : null}
      {error?.field === "_" ? (
        <p role="alert" className="text-text-primary text-sm">
          {error.text}
        </p>
      ) : null}
      {fields ? (
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? words.saving : words.save}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
