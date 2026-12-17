"use client";

// The import of a portfolio (parity CA-086 to CA-091; the product rules "propose, never ask for a technical fact" and
// "what the reading leaves unclear is asked as a choice"): the spreadsheet is read here, in the browser, and nothing
// reaches the server before the person confirms. OneJur proposes which column is which fact and which area each
// lawsuit goes to, and says what each line would do (a case, a lawsuit the firm has, a repeated line, a line it cannot
// read); the person changes what is wrong and opens the cases. The lines go a few at a time and the cases are opened a
// few lines a call, with the count on screen; a batch left half done is continued or undone from the list below, and
// the undo removes only what nobody touched.
import { readSpreadsheet } from "@onejur/import/read";
import { headerChoices, columnLetters, withHeaderAt, type ParsedTable } from "@onejur/import/table";
import { guessColumnMapping, missingRequired, PORTFOLIO_FIELDS, type ColumnMapping } from "@onejur/import/mapping";
import {
  buildPortfolioPreview,
  cnjOf,
  portfolioHeaderScore,
  ROW_ERRORS,
  ROW_WARNINGS,
  withAreas,
  type ImportArea,
  type PortfolioRow,
  type RowError,
  type RowProblem,
} from "@onejur/import/portfolio";
import { CaretDownIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import type { ImportBatch, ImportCounts, ImportView } from "../../../../../domains/casos/index.ts";
import { Button, ButtonLink } from "../../../../../ui/button.tsx";
import { Dialog } from "../../../../../ui/dialog.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { fillTemplate } from "../../../../../ui/fill-template.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import {
  addImportLinesAction,
  commitImportAction,
  discardImportAction,
  revertImportAction,
  startImportAction,
  type Done,
} from "./actions.ts";

/** The largest file read here: a portfolio of thousands of lawsuits is a few megabytes. */
const MOST_FILE_BYTES = 30 * 1024 * 1024;
/** How many lines of what cannot be read are listed; the rest are counted. */
const LINES_SHOWN = 30;

type Words = Record<string, string>;
type Progress = { key: "import.sending" | "import.opening" | "import.undoing"; done: number; total: number };
type Read = { name: string; table: ParsedTable };
type SentLine = PortfolioRow | { line: number; cnj: string; client_name: string; refused?: RowError | "duplicate" };

const todayInBrasilia = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", dateStyle: "short" }).format(new Date());

function inPieces<T>(items: readonly T[], size: number): T[][] {
  const pieces: T[][] = [];
  const step = Math.max(1, Math.floor(size));
  for (let start = 0; start < items.length; start += step) pieces.push(items.slice(start, start + step));
  return pieces;
}

/**
 * `noArea` is what a firm with no area reads in place of the choice of a file: the step where the areas are said, and
 * the way there to who manages the firm account (one text for every place a case would come in).
 */
export function ImportFlow({ view, words, noArea }: { view: ImportView; words: Words; noArea: ReactNode }) {
  const router = useRouter();
  const w = (key: string, values?: Readonly<Record<string, string | number>>) =>
    values ? fillTemplate(words[key] ?? key, values) : (words[key] ?? key);
  const refusal = (code: string) => words[`error.${code}`] ?? words["error.failed"] ?? code;

  const input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState("");
  const [read, setRead] = useState<Read | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [known, setKnown] = useState<{ for: string; numbers: Set<string> } | null>(null);
  const [fallback, setFallback] = useState("");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [result, setResult] = useState<{ batch: string; counts: ImportCounts; undone: boolean } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [undoing, setUndoing] = useState<string | null>(null);
  const [, start] = useTransition();

  const areas: ImportArea[] = view.areas.map((area) => ({
    id: area.id,
    name: area.name,
    lawArea: area.law_area,
    module: area.module_key,
  }));
  const missing = read ? missingRequired(mapping) : [];
  const numbers = useMemo(() => {
    if (!read || mapping.cnj === undefined) return [];
    const column = mapping.cnj;
    return [...new Set(read.table.rows.map((row) => cnjOf(row[column] ?? "")).filter((cnj): cnj is string => !!cnj))];
  }, [read, mapping.cnj]);
  const numbersKey = numbers.join(",");
  const knownReady = known !== null && known.for === numbersKey;

  const staged = useMemo(() => {
    if (!read || missing.length > 0 || !knownReady) return null;
    const preview = buildPortfolioPreview({
      table: read.table,
      mapping,
      existing: known.numbers,
      courts: view.courts,
      source: source.trim() || null,
      today: todayInBrasilia(),
      oldestDay: view.limits.oldest_filed_on,
    });
    return withAreas(preview, areas, fallback || null);
    // The areas come with the page and do not change while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [read, mapping, known, knownReady, missing.length, source, fallback, view]);

  async function askKnown(found: readonly string[]): Promise<Set<string> | null> {
    const all = new Set<string>();
    for (const piece of inPieces(found, 1000)) {
      const answer = await fetch("/api/importar/conhecidos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cnjs: piece }),
      }).catch(() => null);
      if (!answer?.ok) return null;
      const body = (await answer.json().catch(() => null)) as { known?: unknown } | null;
      for (const cnj of Array.isArray(body?.known) ? body.known : []) if (typeof cnj === "string") all.add(cnj);
    }
    return all;
  }

  function chooseMapping(next: ColumnMapping, table: ParsedTable) {
    setMapping(next);
    if (missingRequired(next).length > 0 || next.cnj === undefined) return;
    const column = next.cnj;
    const found = [...new Set(table.rows.map((row) => cnjOf(row[column] ?? "")).filter((c): c is string => !!c))];
    const key = found.join(",");
    if (known?.for === key) return;
    setKnown(null);
    void askKnown(found).then((set) => {
      if (set) setKnown({ for: key, numbers: set });
      else setFailure("failed");
    });
  }

  function takeTable(name: string, table: ParsedTable) {
    setRead({ name, table });
    chooseMapping(guessColumnMapping(table.headers), table);
  }

  async function pick(file: File | undefined) {
    setFileProblem(null);
    setFailure(null);
    setResult(null);
    setRead(null);
    setKnown(null);
    if (!file) return;
    if (file.size > MOST_FILE_BYTES) {
      setFileProblem("too_large");
      return;
    }
    setReading(true);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const answer = readSpreadsheet(bytes, { headerScore: portfolioHeaderScore });
    setReading(false);
    if (!answer.ok) {
      setFileProblem(answer.code);
      return;
    }
    takeTable(file.name, answer.table);
  }

  /** Calls a step until the batch says it is done, with its count on screen. */
  async function loop(
    batch: string,
    step: (batch: string) => Promise<Done<{ done: boolean; counts: ImportCounts }>>,
    key: Progress["key"],
    left: (counts: ImportCounts) => number,
  ): Promise<ImportCounts | null> {
    for (;;) {
      const answer = await step(batch);
      if (!answer.ok) {
        setFailure(answer.code);
        return null;
      }
      const { counts } = answer.data;
      setProgress({ key, done: counts.lines - left(counts), total: counts.lines });
      if (answer.data.done) return counts;
    }
  }

  async function open(rows: SentLine[]) {
    setFailure(null);
    const begun = await startImportAction({ source: source.trim(), file: read?.name ?? "", total: rows.length });
    if (!begun.ok) {
      setFailure(begun.code);
      return;
    }
    const batch = begun.data.batch;
    let sent = 0;
    setProgress({ key: "import.sending", done: 0, total: rows.length });
    for (const piece of inPieces(rows, view.limits.rows_per_call)) {
      const added = await addImportLinesAction(batch, piece);
      if (!added.ok) {
        setFailure(added.code);
        setProgress(null);
        router.refresh();
        return;
      }
      sent += piece.length;
      setProgress({ key: "import.sending", done: sent, total: rows.length });
    }
    const counts = await loop(batch, commitImportAction, "import.opening", (c) => c.pending);
    setProgress(null);
    if (counts) {
      setRead(null);
      setResult({ batch, counts, undone: false });
    } else {
      setFailure((code) => code ?? "failed");
    }
    router.refresh();
  }

  async function continueBatch(batch: ImportBatch) {
    setFailure(null);
    const counts = await loop(batch.id, commitImportAction, "import.opening", (c) => c.pending);
    setProgress(null);
    if (counts) setResult({ batch: batch.id, counts, undone: false });
    router.refresh();
  }

  async function undo(batch: string) {
    setUndoing(null);
    setFailure(null);
    const counts = await loop(batch, revertImportAction, "import.undoing", (c) => c.created);
    setProgress(null);
    if (counts) setResult({ batch, counts, undone: true });
    router.refresh();
  }

  async function discard(batch: string) {
    setFailure(null);
    const answer = await discardImportAction(batch);
    if (!answer.ok) setFailure(answer.code);
    router.refresh();
  }

  const busy = progress !== null;
  const creating = staged
    ? staged.preview.rows.flatMap((row) => (row.action === "create" && row.row ? [row.row] : []))
    : [];
  // Every line of the file goes to the batch: a line that opens a case with what it carries, one the firm has with
  // its number, and one that does not go with why, so the batch counts as the screen did.
  const lines: SentLine[] = staged
    ? staged.preview.rows.map((row): SentLine => {
        if (row.action === "create" && row.row) return row.row;
        const base = {
          line: row.line,
          cnj: (cnjOf(row.cnjLabel) ?? row.cnjLabel).slice(0, 40),
          client_name: row.clientName,
        };
        if (row.action === "exists") return base;
        return { ...base, refused: row.action === "duplicate" ? "duplicate" : (row.error ?? "invalid_cnj") };
      })
    : [];
  const needsArea = staged !== null && staged.reading.unread > 0 && !fallback;
  const over = lines.length > view.limits.max_rows;
  const columnName = (index: number) =>
    read?.table.headers[index]?.trim() || w("import.column_unnamed", { letter: columnLetters(index) });

  if (!view.can) {
    return (
      <Notice tone="info">
        <span className="flex flex-col gap-1">
          <strong>{w("import.not_allowed_title")}</strong>
          {w("import.not_allowed_line")}
        </span>
      </Notice>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {failure ? (
        <Notice tone="error">{failure === "interrupted" ? w("import.stopped") : refusal(failure)}</Notice>
      ) : null}

      {progress ? (
        <section
          className="border-grey-100 bg-background-paper flex flex-col gap-3 rounded-xl border p-6"
          aria-live="polite"
        >
          <p className="text-text-primary text-base font-semibold">
            {w(progress.key, { done: progress.done, total: progress.total })}
          </p>
          <div className="bg-grey-50 h-2 overflow-hidden rounded-full" aria-hidden>
            <div
              className="bg-primary-fill h-full rounded-full transition-[width]"
              style={{ width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%` }}
            />
          </div>
        </section>
      ) : result ? (
        <Outcome result={result} w={w} onUndo={() => setUndoing(result.batch)} onAnother={() => setResult(null)} />
      ) : (
        <section className="border-grey-100 bg-background-paper flex flex-col gap-4 rounded-xl border p-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-text-primary-dark text-lg font-bold">{w("import.choose_title")}</h2>
            <p className="text-text-muted text-sm">{w("import.choose_line")}</p>
          </div>
          {view.areas.length === 0 ? (
            noArea
          ) : (
            <>
              <Field
                name="source"
                label={w("import.source")}
                hint={w("import.source_hint")}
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
                  aria-label={w("import.choose")}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    start(() => void pick(file));
                  }}
                />
                <Button
                  variant={read ? "outline" : "primary"}
                  onClick={() => input.current?.click()}
                  disabled={reading}
                >
                  {read ? w("import.choose_other") : w("import.choose")}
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
            </>
          )}
        </section>
      )}

      {read && !busy && !result ? (
        <details
          open={missing.length > 0}
          className="border-grey-100 bg-background-paper group rounded-xl border p-6 [&_summary::-webkit-details-marker]:hidden"
        >
          <summary className="text-text-primary-dark flex cursor-pointer list-none items-start justify-between gap-4">
            <span className="flex flex-col gap-1">
              <span className="text-lg font-bold">{w("import.columns_title")}</span>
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
                name="header"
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
              {PORTFOLIO_FIELDS.map((field) => {
                const label = w(`import.field.${field}`);
                return (
                  <SelectField
                    key={field}
                    name={`col-${field}`}
                    label={field === "cnj" || field === "client_name" ? w("import.required", { field: label }) : label}
                    value={mapping[field] === undefined ? "" : String(mapping[field])}
                    options={[
                      { value: "", label: w("import.column_none") },
                      ...read.table.headers.map((_, index) => ({ value: String(index), label: columnName(index) })),
                    ]}
                    onChange={(event) => {
                      const next: ColumnMapping = { ...mapping };
                      const value = event.target.value;
                      if (value === "") delete next[field];
                      else {
                        // A column serves one fact: the one it served before lets it go.
                        for (const other of PORTFOLIO_FIELDS) if (next[other] === Number(value)) delete next[other];
                        next[field] = Number(value);
                      }
                      chooseMapping(next, read.table);
                    }}
                  />
                );
              })}
            </div>
            {mapping.client_document === undefined ? (
              <p className="text-text-muted text-sm">{w("import.no_document")}</p>
            ) : null}
          </div>
        </details>
      ) : null}

      {read && !busy && !result && missing.length > 0 ? (
        <Notice tone="warning">
          {w("import.missing", { names: missing.map((field) => w(`import.field.${field}`)).join(", ") })}
        </Notice>
      ) : null}

      {read && !busy && !result && missing.length === 0 && !knownReady ? (
        <p className="text-text-muted text-sm">{w("import.checking")}</p>
      ) : null}

      {staged && !busy && !result ? (
        <Confer
          staged={staged}
          areas={areas}
          fallback={fallback}
          setFallback={setFallback}
          w={w}
          needsArea={needsArea}
          over={over}
          max={view.limits.max_rows}
          count={creating.length}
          onOpen={() => start(() => void open(lines))}
        />
      ) : null}

      <History
        batches={view.batches}
        w={w}
        busy={busy}
        onContinue={(batch) => start(() => void continueBatch(batch))}
        onUndo={(batch) => setUndoing(batch.id)}
        onDiscard={(batch) => start(() => void discard(batch.id))}
      />

      <Dialog
        open={undoing !== null}
        onClose={() => setUndoing(null)}
        title={w("import.undo_title")}
        footer={
          <>
            <Button variant="outline" onClick={() => setUndoing(null)}>
              {w("import.keep")}
            </Button>
            <Button onClick={() => undoing && start(() => void undo(undoing))}>{w("import.undo_confirm")}</Button>
          </>
        }
      >
        <p className="text-text-primary text-sm">{w("import.undo_removes")}</p>
        <p className="text-text-muted text-sm">{w("import.undo_stays")}</p>
      </Dialog>
    </div>
  );
}

type W = (key: string, values?: Readonly<Record<string, string | number>>) => string;

function Confer({
  staged,
  areas,
  fallback,
  setFallback,
  w,
  needsArea,
  over,
  max,
  count,
  onOpen,
}: {
  staged: ReturnType<typeof withAreas>;
  areas: ImportArea[];
  fallback: string;
  setFallback: (value: string) => void;
  w: W;
  needsArea: boolean;
  over: boolean;
  max: number;
  count: number;
  onOpen: () => void;
}) {
  const { preview, reading } = staged;
  const errors = ROW_ERRORS.filter((code) => preview.problems[code]);
  const warnings = ROW_WARNINGS.filter((code) => preview.problems[code]);
  const failed = preview.rows.filter((row) => row.action === "error");
  const ended = preview.endedStatuses.reduce((sum, item) => sum + item.lines, 0);
  const problem = (code: RowProblem) => (
    <li key={code} className="flex items-baseline justify-between gap-3">
      <span>{w(`import.problem.${code}`)}</span>
      <span className="text-text-primary-dark shrink-0 font-bold tabular-nums">{preview.problems[code]}</span>
    </li>
  );
  return (
    <section className="border-grey-100 bg-background-paper flex flex-col gap-5 rounded-xl border p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-text-primary-dark text-lg font-bold">{w("import.confer_title")}</h2>
        <p className="text-text-muted text-sm">{w("import.confer_line")}</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(["create", "exists", "duplicate", "error"] as const).map((action) => (
          <div key={action} className="border-grey-100 flex flex-col gap-1 rounded-lg border p-4">
            <dt className="text-text-primary text-sm font-semibold">{w(`import.summary.${action}`)}</dt>
            <dd className="text-text-primary-dark text-3xl font-extrabold tabular-nums">{preview.summary[action]}</dd>
          </div>
        ))}
      </dl>

      {count > 0 ? (
        <div className="flex flex-col gap-3">
          <h3 className="text-text-primary-dark text-base font-bold">{w("import.areas_title")}</h3>
          <p className="text-text-muted text-sm">{w("import.areas_info")}</p>
          <ul className="flex max-w-2xl flex-col gap-1.5 text-sm">
            {reading.read.map((item) => (
              <li key={item.area.id} className="flex items-baseline justify-between gap-3">
                <span>
                  {item.area.name} <span className="text-text-muted">· {w("import.area_read")}</span>
                </span>
                <span className="text-text-primary-dark font-bold tabular-nums">{item.lines}</span>
              </li>
            ))}
            {reading.unread > 0 ? (
              <li className="flex items-baseline justify-between gap-3">
                <span>{w("import.areas_unread")}</span>
                <span className="text-text-primary-dark font-bold tabular-nums">{reading.unread}</span>
              </li>
            ) : null}
          </ul>
          {reading.unread > 0 ? (
            <SelectField
              name="fallback"
              label={w("import.areas_unread_go")}
              placeholder={w("import.area_choose")}
              value={fallback}
              options={areas.map((area) => ({ value: area.id, label: area.name }))}
              onChange={(event) => setFallback(event.target.value)}
              hint={needsArea ? w("import.area_needed") : undefined}
            />
          ) : null}
        </div>
      ) : null}

      {ended > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-text-primary-dark text-base font-bold">{w("import.ended_title")}</h3>
          <p className="text-text-muted text-sm">{w("import.ended_line")}</p>
          <ul className="flex max-w-2xl flex-col gap-1 text-sm">
            {preview.endedStatuses.map((item) => (
              <li key={item.label} className="flex items-baseline justify-between gap-3">
                <span>{item.label}</span>
                <span className="text-text-primary-dark font-bold tabular-nums">{item.lines}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {errors.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-text-primary-dark text-base font-bold">{w("import.errors_title")}</h3>
          <ul className="flex max-w-2xl flex-col gap-1 text-sm">{errors.map(problem)}</ul>
        </div>
      ) : null}
      {warnings.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-text-primary-dark text-base font-bold">{w("import.warnings_title")}</h3>
          <ul className="flex max-w-2xl flex-col gap-1 text-sm">{warnings.map(problem)}</ul>
        </div>
      ) : null}
      {failed.length > 0 ? (
        <details className="text-sm">
          <summary className="text-primary cursor-pointer font-semibold">{w("import.lines_title")}</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {failed.slice(0, LINES_SHOWN).map((row) => (
              <li key={row.line} className="flex flex-wrap gap-x-2">
                <span className="text-text-primary-dark font-semibold">{w("import.line", { line: row.line })}</span>
                {row.cnjLabel ? <span className="tabular-nums">{row.cnjLabel}</span> : null}
                <span className="text-text-muted">{row.error ? w(`import.problem.${row.error}`) : null}</span>
              </li>
            ))}
          </ul>
          {failed.length > LINES_SHOWN ? (
            <p className="text-text-muted mt-1">{w("import.lines_more", { count: failed.length - LINES_SHOWN })}</p>
          ) : null}
        </details>
      ) : null}

      {over ? <Notice tone="warning">{w("import.over", { max })}</Notice> : null}
      {count === 0 ? (
        <Notice tone="info">{w("import.nothing")}</Notice>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button onClick={onOpen} disabled={needsArea || over}>
            {count === 1 ? w("import.go_one") : w("import.go", { count })}
          </Button>
        </div>
      )}
    </section>
  );
}

function Outcome({
  result,
  w,
  onUndo,
  onAnother,
}: {
  result: { batch: string; counts: ImportCounts; undone: boolean };
  w: W;
  onUndo: () => void;
  onAnother: () => void;
}) {
  const shown = result.undone
    ? (["reverted", "kept", "exists", "refused"] as const)
    : (["created", "exists", "refused"] as const);
  return (
    <section
      className="border-grey-100 bg-background-paper flex flex-col gap-4 rounded-xl border p-6"
      aria-live="polite"
    >
      <h2 className="text-text-primary-dark text-lg font-bold">
        {result.undone ? w("import.state.reverted") : w("import.done_title")}
      </h2>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {shown.map((key) => (
          <div key={key} className="border-grey-100 flex flex-col gap-1 rounded-lg border p-4">
            <dt className="text-text-primary text-sm font-semibold">{w(`import.count.${key}`)}</dt>
            <dd className="text-text-primary-dark text-3xl font-extrabold tabular-nums">{result.counts[key]}</dd>
          </div>
        ))}
      </dl>
      {result.undone ? null : <p className="text-text-muted text-sm">{w("import.done_next")}</p>}
      <div className="flex flex-wrap gap-3">
        <ButtonLink href="/casos">{w("import.see_cases")}</ButtonLink>
        {result.counts.exists + result.counts.refused + result.counts.kept > 0 ? (
          <ButtonLink href={`/casos/importar/${result.batch}`} variant="outline">
            {w("import.see_lines")}
          </ButtonLink>
        ) : null}
        {result.undone ? null : (
          <Button variant="outline" onClick={onUndo}>
            {w("import.undo")}
          </Button>
        )}
        <Button variant="text" onClick={onAnother}>
          {w("import.another")}
        </Button>
      </div>
    </section>
  );
}

const DAY = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" });
const WHEN = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});

function History({
  batches,
  w,
  busy,
  onContinue,
  onUndo,
  onDiscard,
}: {
  batches: ImportBatch[];
  w: W;
  busy: boolean;
  onContinue: (batch: ImportBatch) => void;
  onUndo: (batch: ImportBatch) => void;
  onDiscard: (batch: ImportBatch) => void;
}) {
  if (batches.length === 0) return null;
  return (
    <section className="border-grey-100 bg-background-paper flex flex-col gap-3 rounded-xl border p-6">
      <h2 className="text-text-primary-dark text-lg font-bold">{w("import.history_title")}</h2>
      <ul className="divide-grey-100 flex flex-col divide-y">
        {batches.map((batch) => {
          const complete = batch.counts.lines >= batch.rows_total;
          const noted = batch.counts.exists + batch.counts.refused + batch.counts.kept;
          return (
            <li key={batch.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-text-primary flex flex-wrap items-center gap-2 font-semibold">
                  <span className="truncate">{batch.file_name ?? w("import.history_unnamed")}</span>
                  <span className="bg-grey-50 text-text-secondary-dark rounded-full px-2 py-0.5 text-xs font-semibold">
                    {w(`import.state.${batch.state}`)}
                  </span>
                </span>
                <span className="text-text-muted text-sm">
                  {w("import.history_by", { when: WHEN.format(new Date(batch.created_at)), by: batch.by ?? "" })}
                </span>
                <span className="text-text-muted text-sm">
                  {batch.state === "received"
                    ? w("import.history_waiting", { day: DAY.format(new Date(batch.expires_at)) })
                    : `${w("import.count.created")}: ${batch.counts.created} · ${w("import.count.exists")}: ${batch.counts.exists} · ${w("import.count.refused")}: ${batch.counts.refused}${
                        batch.counts.reverted + batch.counts.kept > 0
                          ? ` · ${w("import.count.reverted")}: ${batch.counts.reverted} · ${w("import.count.kept")}: ${batch.counts.kept}`
                          : ""
                      }`}
                </span>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {batch.state === "applying" || (batch.state === "received" && complete) ? (
                  <Button size="sm" onClick={() => onContinue(batch)} disabled={busy}>
                    {w("import.continue")}
                  </Button>
                ) : null}
                {batch.state === "reverting" ? (
                  <Button size="sm" onClick={() => onUndo(batch)} disabled={busy}>
                    {w("import.continue_undo")}
                  </Button>
                ) : null}
                {batch.state === "applying" || batch.state === "done" ? (
                  <Button size="sm" variant="outline" onClick={() => onUndo(batch)} disabled={busy}>
                    {w("import.undo")}
                  </Button>
                ) : null}
                {batch.state === "received" ? (
                  <Button size="sm" variant="outline" onClick={() => onDiscard(batch)} disabled={busy}>
                    {w("import.discard")}
                  </Button>
                ) : null}
                {noted > 0 ? (
                  <Link href={`/casos/importar/${batch.id}`} className="text-primary self-center text-sm font-semibold">
                    {w("import.see_lines")}
                  </Link>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
