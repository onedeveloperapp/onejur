"use client";

// The open deadlines of the previous system (parity TB-044; the canvas "Prazos em aberto do sistema anterior", the
// owner on 2026-12-05; the product rules "propose, never ask for a technical fact" and "a line that may repeat another
// is said, never dropped"): the spreadsheet is read here, in the browser, each fact by the column OneJur proposes and
// the days in the order their column writes them; before anything is written the server says what each line would
// come to over what the firm has now (in the queue to confirm, already there, past in the previous system, or left out
// with why); then the lines are brought, each to be confirmed by who looks after the deadlines. What was left out is
// shown to who brought it, the past ones to download.
import {
  DEADLINE_FIELDS,
  DEADLINE_REQUIRED,
  deadlineHeaderScore,
  deadlineLines,
  deadlineLinesCsv,
  guessDeadlineMapping,
  missingDeadlineFields,
  type DeadlineLine,
  type DeadlineMapping,
} from "@onejur/import/mapping";
import { readSpreadsheet } from "@onejur/import/read";
import { columnLetters, headerChoices, withHeaderAt, type ParsedTable } from "@onejur/import/table";
import { formatCnj } from "@onejur/rules/cnj";
import { CaretDownIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import type {
  DeadlineCounts,
  DeadlineImportBatch,
  DeadlineImportView,
  DeadlinePreview,
  DeadlinePreviewLine,
} from "../../../../../domains/casos/index.ts";
import { Button, ButtonLink } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { fillTemplate } from "../../../../../ui/fill-template.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { bringDeadlinesAction } from "./actions.ts";

/** The largest file read here: a list of open deadlines is far smaller than a portfolio. */
const MOST_FILE_BYTES = 30 * 1024 * 1024;
/** How many lines of each list are named; the rest are counted. */
const LINES_SHOWN = 30;
const OUTCOMES = ["queued", "already", "past", "refused"] as const;

type Words = Record<string, string>;
type W = (key: string, values?: Readonly<Record<string, string | number>>) => string;
type Read = { name: string; table: ParsedTable };
type Checked = { for: string; lines: DeadlinePreviewLine[]; counts: DeadlineCounts };
type Brought = { counts: { lines: number } & DeadlineCounts; lines: DeadlinePreviewLine[]; past: DeadlineLine[] };

const dayOf = (value: string): string => value.slice(0, 10).split("-").reverse().join("/");
const WHEN = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});

function keyOf(read: Read, mapping: DeadlineMapping): string {
  return `${read.name}|${read.table.filled?.header ?? 0}|${read.table.rows.length}|${JSON.stringify(mapping)}`;
}

export function DeadlinesImport({ view, words }: { view: DeadlineImportView; words: Words }) {
  const router = useRouter();
  const w: W = (key, values) => (values ? fillTemplate(words[key] ?? key, values) : (words[key] ?? key));
  const refusal = (code: string) => words[`error.${code}`] ?? words["error.failed"] ?? code;

  const input = useRef<HTMLInputElement>(null);
  const asked = useRef<string | null>(null);
  const [source, setSource] = useState("");
  const [read, setRead] = useState<Read | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [mapping, setMapping] = useState<DeadlineMapping>({});
  const [checked, setChecked] = useState<Checked | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [bringing, setBringing] = useState(false);
  const [brought, setBrought] = useState<Brought | null>(null);
  const [, start] = useTransition();

  const lines = useMemo(() => (read ? deadlineLines(read.table, mapping) : []), [read, mapping]);
  const missing = read ? missingDeadlineFields(mapping) : [];
  const sent = lines.slice(0, view.max_lines);
  const currentKey = read ? keyOf(read, mapping) : null;
  const preview = checked && checked.for === currentKey ? checked : null;

  /** Asks the server what each line would come to: nothing is written. Only the latest ask is kept. */
  async function check(found: readonly DeadlineLine[], forKey: string) {
    asked.current = forKey;
    setFailure(null);
    if (found.length === 0) return;
    const answer = await fetch("/api/importar/prazos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lines: found.slice(0, view.max_lines) }),
    }).catch(() => null);
    const body = (await answer?.json().catch(() => null)) as DeadlinePreview | { code?: string } | null;
    if (asked.current !== forKey) return;
    if (!answer?.ok || !body || !("ok" in body) || !body.ok) {
      setFailure((body && "code" in body && body.code) || "failed");
      return;
    }
    setChecked({ for: forKey, lines: body.lines, counts: body.counts });
  }

  function chooseMapping(next: DeadlineMapping, file: Read) {
    setMapping(next);
    if (missingDeadlineFields(next).length > 0) return;
    void check(deadlineLines(file.table, next), keyOf(file, next));
  }

  function takeTable(name: string, table: ParsedTable) {
    const file = { name, table };
    setRead(file);
    chooseMapping(guessDeadlineMapping(table.headers), file);
  }

  async function pick(file: File | undefined) {
    setFileProblem(null);
    setFailure(null);
    setBrought(null);
    setRead(null);
    setChecked(null);
    asked.current = null;
    if (!file) return;
    if (file.size > MOST_FILE_BYTES) {
      setFileProblem("too_large");
      return;
    }
    setReading(true);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const answer = readSpreadsheet(bytes, { headerScore: deadlineHeaderScore });
    setReading(false);
    if (!answer.ok) {
      setFileProblem(answer.code);
      return;
    }
    takeTable(file.name, answer.table);
  }

  async function bring() {
    if (!read || !preview) return;
    setFailure(null);
    setBringing(true);
    const answer = await bringDeadlinesAction({ source: source.trim(), file: read.name, lines: sent }).catch(
      () => null,
    );
    setBringing(false);
    if (!answer?.ok) {
      setFailure(answer?.code ?? "failed");
      return;
    }
    const past = new Set(preview.lines.filter((line) => line.outcome === "past").map((line) => line.line));
    setBrought({ counts: answer.data.counts, lines: preview.lines, past: sent.filter((line) => past.has(line.line)) });
    setRead(null);
    setChecked(null);
    asked.current = null;
    start(() => router.refresh());
  }

  function downloadPast(past: readonly DeadlineLine[]) {
    const csv = deadlineLinesCsv(past, [
      w("deadlines_import.csv_line"),
      w("deadlines_import.field.cnj"),
      w("deadlines_import.field.title"),
      w("deadlines_import.field.due_on"),
    ]);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = w("deadlines_import.past_file");
    link.click();
    URL.revokeObjectURL(url);
  }

  const columnName = (index: number) =>
    read?.table.headers[index]?.trim() || w("import.column_unnamed", { letter: columnLetters(index) });
  const sampleOf = (field: (typeof DEADLINE_FIELDS)[number]): string | null => {
    const column = mapping[field];
    if (!read || column === undefined) return null;
    return read.table.rows.map((row) => String(row[column] ?? "").trim()).find(Boolean) ?? null;
  };
  const checking = read !== null && missing.length === 0 && lines.length > 0 && preview === null && failure === null;
  const pastLines = preview
    ? sent.filter((line) => preview.lines.some((said) => said.line === line.line && said.outcome === "past"))
    : [];

  return (
    <section aria-labelledby="prazos-anteriores" className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 id="prazos-anteriores" className="text-text-primary-dark text-lg font-bold">
          {w("deadlines_import.title")}
        </h2>
        <p className="text-text-muted text-sm">{w("deadlines_import.line")}</p>
      </div>

      {view.waiting > 0 && !brought ? (
        <Notice tone="info">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {view.waiting === 1
              ? w("deadlines_import.waiting_one")
              : w("deadlines_import.waiting", { count: view.waiting })}
            <ButtonLink href="/prazos?ver=confirmar" variant="text" size="sm">
              {w("deadlines_import.see")}
            </ButtonLink>
          </span>
        </Notice>
      ) : null}

      {failure ? <Notice tone="error">{refusal(failure)}</Notice> : null}

      {bringing ? (
        <section
          className="border-grey-100 bg-background-paper flex flex-col gap-3 rounded-xl border p-6"
          aria-live="polite"
        >
          <p className="text-text-primary text-base font-semibold">{w("deadlines_import.bringing")}</p>
        </section>
      ) : brought ? (
        <Outcome
          brought={brought}
          w={w}
          onDownload={() => downloadPast(brought.past)}
          onAnother={() => setBrought(null)}
        />
      ) : (
        <section className="border-grey-100 bg-background-paper flex flex-col gap-4 rounded-xl border p-6">
          <Field
            name="prazos-origem"
            label={w("deadlines_import.source")}
            hint={w("deadlines_import.source_hint")}
            placeholder={w("import.source_placeholder")}
            value={source}
            maxLength={60}
            onChange={(event) => setSource(event.target.value)}
          />
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={input}
              type="file"
              accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              className="sr-only"
              aria-label={w("deadlines_import.choose")}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                start(() => void pick(file));
              }}
            />
            <Button variant={read ? "outline" : "primary"} onClick={() => input.current?.click()} disabled={reading}>
              {read ? w("deadlines_import.choose_other") : w("deadlines_import.choose")}
            </Button>
            {reading ? <span className="text-text-muted text-sm">{w("import.reading")}</span> : null}
            {read ? (
              <span className="text-text-muted text-sm">
                {w("import.read", { rows: read.table.rows.length, file: read.name })}
                {read.table.sheet ? ` ${w("import.sheet", { sheet: read.table.sheet })}` : ""}
              </span>
            ) : null}
          </div>
          {fileProblem ? <Notice tone="error">{w(`import.file.${fileProblem}`)}</Notice> : null}
        </section>
      )}

      {read && !bringing && !brought ? (
        <details
          open={missing.length > 0}
          className="border-grey-100 bg-background-paper group rounded-xl border p-6 [&_summary::-webkit-details-marker]:hidden"
        >
          <summary className="text-text-primary-dark flex cursor-pointer list-none items-start justify-between gap-4">
            <span className="flex flex-col gap-1">
              <span className="text-base font-bold">{w("import.columns_title")}</span>
              <span className="text-text-muted text-sm font-normal">{w("import.columns_line")}</span>
            </span>
            <span className="text-primary flex shrink-0 items-center gap-1 text-sm font-semibold">
              <span className="group-open:hidden">{w("import.columns_open")}</span>
              <span className="hidden group-open:inline">{w("import.columns_close")}</span>
              <CaretDownIcon size={16} aria-hidden className="transition-transform group-open:rotate-180" />
            </span>
          </summary>
          <div className="mt-4 flex flex-col gap-4">
            {headerChoices(read.table).length > 1 ? (
              <SelectField
                name="prazos-titulos"
                label={w("import.header_at")}
                value={String(read.table.filled?.header ?? 0)}
                options={headerChoices(read.table).map((choice) => ({
                  value: String(choice.index),
                  label: `${w("import.line", { line: choice.line })}: ${choice.preview}`,
                }))}
                onChange={(event) => {
                  const next = withHeaderAt(read.table, Number(event.target.value));
                  if (next.ok) takeTable(read.name, next.table);
                }}
              />
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              {DEADLINE_FIELDS.map((field) => {
                const label = w(`deadlines_import.field.${field}`);
                const sample = sampleOf(field);
                return (
                  <SelectField
                    key={field}
                    name={`prazos-col-${field}`}
                    label={DEADLINE_REQUIRED.includes(field) ? w("import.required", { field: label }) : label}
                    value={mapping[field] === undefined ? "" : String(mapping[field])}
                    hint={
                      field === "starts_on"
                        ? w("deadlines_import.starts_on_hint")
                        : sample
                          ? w("deadlines_import.sample", { value: sample })
                          : undefined
                    }
                    options={[
                      { value: "", label: w("import.column_none") },
                      ...read.table.headers.map((_, index) => ({ value: String(index), label: columnName(index) })),
                    ]}
                    onChange={(event) => {
                      const next: DeadlineMapping = { ...mapping };
                      const value = event.target.value;
                      if (value === "") delete next[field];
                      else {
                        // A column serves one fact: the one it served before lets it go.
                        for (const other of DEADLINE_FIELDS) if (next[other] === Number(value)) delete next[other];
                        next[field] = Number(value);
                      }
                      chooseMapping(next, read);
                    }}
                  />
                );
              })}
            </div>
          </div>
        </details>
      ) : null}

      {read && !bringing && !brought && missing.length > 0 ? (
        <Notice tone="warning">
          {w("import.missing", { names: missing.map((field) => w(`deadlines_import.field.${field}`)).join(", ") })}
        </Notice>
      ) : null}

      {read && !bringing && !brought && missing.length === 0 && lines.length === 0 ? (
        <Notice tone="info">{w("deadlines_import.nothing")}</Notice>
      ) : null}

      {checking ? <p className="text-text-muted text-sm">{w("deadlines_import.checking")}</p> : null}

      {preview && read && !bringing && !brought ? (
        <section className="border-grey-100 bg-background-paper flex flex-col gap-5 rounded-xl border p-6">
          <div className="flex flex-col gap-1">
            <h3 className="text-text-primary-dark text-base font-bold">{w("deadlines_import.confer_title")}</h3>
            <p className="text-text-muted text-sm">{w("deadlines_import.confer_line")}</p>
          </div>
          <Tiles counts={preview.counts} w={w} done={false} />
          <Repeats lines={preview.lines} w={w} />
          <LeftOut lines={preview.lines} past={pastLines} w={w} onDownload={() => downloadPast(pastLines)} />
          {lines.length > view.max_lines ? (
            <Notice tone="warning">{w("deadlines_import.over", { max: view.max_lines })}</Notice>
          ) : null}
          {preview.counts.queued === 0 ? (
            <Notice tone="info">{w("deadlines_import.nothing")}</Notice>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-text-muted text-sm">{w("deadlines_import.what")}</p>
              <span>
                <Button onClick={() => start(() => void bring())}>
                  {preview.counts.queued === 1
                    ? w("deadlines_import.go_one")
                    : w("deadlines_import.go", { count: preview.counts.queued })}
                </Button>
              </span>
            </div>
          )}
        </section>
      ) : null}

      <History batches={view.batches} w={w} />
    </section>
  );
}

/** How many lines come to each outcome: before bringing them (what each will do) and after (what each did). */
function Tiles({ counts, w, done }: { counts: DeadlineCounts; w: W; done: boolean }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {OUTCOMES.map((outcome) => (
        <div key={outcome} className="border-grey-100 flex flex-col gap-1 rounded-lg border p-4">
          <dt className="text-text-primary text-sm font-semibold">
            {done ? w(`deadlines_import.done.${outcome}`) : w(`deadlines_import.summary.${outcome}`)}
          </dt>
          <dd className="text-text-primary-dark text-3xl font-extrabold tabular-nums">{counts[outcome]}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The lines a business day near a deadline of their lawsuit, told in other words: brought, each saying which. */
function Repeats({ lines, w }: { lines: readonly DeadlinePreviewLine[]; w: W }) {
  const near = lines.filter((line) => line.outcome === "queued" && line.twin);
  if (near.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-text-primary-dark text-sm font-bold">{w("deadlines_import.repeats_title")}</h4>
      <p className="text-text-muted text-sm">{w("deadlines_import.repeats_line")}</p>
      <ul className="flex max-w-3xl flex-col gap-1 text-sm">
        {near.slice(0, LINES_SHOWN).map((line) => (
          <li key={line.line} className="flex flex-wrap gap-x-2">
            <span className="text-text-primary-dark font-semibold">{w("import.line", { line: line.line })}</span>
            {line.title ? <span>{line.title}</span> : null}
            <span className="text-text-muted">
              {w("deadlines_import.repeats_item", { title: line.twin?.title ?? "", day: dayOf(line.twin?.day ?? "") })}
            </span>
          </li>
        ))}
      </ul>
      {near.length > LINES_SHOWN ? (
        <p className="text-text-muted text-sm">{w("import.lines_more", { count: near.length - LINES_SHOWN })}</p>
      ) : null}
    </div>
  );
}

/** What does not go: the lines past in the previous system, to download, and the ones refused, each with why. */
function LeftOut({
  lines,
  past,
  w,
  onDownload,
}: {
  lines: readonly DeadlinePreviewLine[];
  past: readonly DeadlineLine[];
  w: W;
  onDownload: () => void;
}) {
  const refused = lines.filter((line) => line.outcome === "refused");
  return (
    <>
      {past.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h4 className="text-text-primary-dark text-sm font-bold">{w("deadlines_import.past_title")}</h4>
          <p className="text-text-muted text-sm">{w("deadlines_import.past_line")}</p>
          <span>
            <Button variant="outline" size="sm" onClick={onDownload}>
              {w("deadlines_import.past_download")}
            </Button>
          </span>
        </div>
      ) : null}
      {refused.length > 0 ? (
        <details className="text-sm" open={refused.length <= 5}>
          <summary className="text-primary cursor-pointer font-semibold">{w("deadlines_import.refused_title")}</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {refused.slice(0, LINES_SHOWN).map((line) => (
              <li key={line.line} className="flex flex-wrap gap-x-2">
                <span className="text-text-primary-dark font-semibold">{w("import.line", { line: line.line })}</span>
                {line.cnj ? <span className="tabular-nums">{formatCnj(line.cnj) ?? line.cnj}</span> : null}
                <span className="text-text-muted">{w(`deadlines_import.code.${line.code ?? "invalid_cnj"}`)}</span>
              </li>
            ))}
          </ul>
          {refused.length > LINES_SHOWN ? (
            <p className="text-text-muted mt-1">{w("import.lines_more", { count: refused.length - LINES_SHOWN })}</p>
          ) : null}
        </details>
      ) : null}
    </>
  );
}

function Outcome({
  brought,
  w,
  onDownload,
  onAnother,
}: {
  brought: Brought;
  w: W;
  onDownload: () => void;
  onAnother: () => void;
}) {
  return (
    <section
      className="border-grey-100 bg-background-paper flex flex-col gap-4 rounded-xl border p-6"
      aria-live="polite"
    >
      <h3 className="text-text-primary-dark text-base font-bold">{w("deadlines_import.done_title")}</h3>
      <Tiles counts={brought.counts} w={w} done />
      {brought.counts.queued > 0 ? <p className="text-text-muted text-sm">{w("deadlines_import.done_next")}</p> : null}
      <LeftOut lines={brought.lines} past={brought.past} w={w} onDownload={onDownload} />
      <div className="flex flex-wrap gap-3">
        {brought.counts.queued > 0 ? (
          <ButtonLink href="/prazos?ver=confirmar">{w("deadlines_import.see")}</ButtonLink>
        ) : null}
        <Button variant="text" onClick={onAnother}>
          {w("deadlines_import.another")}
        </Button>
      </div>
    </section>
  );
}

function History({ batches, w }: { batches: readonly DeadlineImportBatch[]; w: W }) {
  if (batches.length === 0) return null;
  return (
    <section className="border-grey-100 bg-background-paper flex flex-col gap-3 rounded-xl border p-6">
      <h3 className="text-text-primary-dark text-base font-bold">{w("deadlines_import.history_title")}</h3>
      <ul className="divide-grey-100 flex flex-col divide-y">
        {batches.map((batch) => (
          <li key={batch.id} className="flex flex-col gap-0.5 py-3">
            <span className="text-text-primary truncate font-semibold">
              {batch.file_name ?? w("import.history_unnamed")}
            </span>
            <span className="text-text-muted text-sm">
              {w("import.history_by", { when: WHEN.format(new Date(batch.created_at)), by: batch.by ?? "" })}
            </span>
            <span className="text-text-muted text-sm">
              {w("deadlines_import.history_counts", {
                queued: batch.counts.queued,
                already: batch.counts.already,
                past: batch.counts.past,
                refused: batch.counts.refused,
              })}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
