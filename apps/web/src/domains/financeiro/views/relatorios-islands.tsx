"use client";

// The islands of the books' reports (docs/PLANO.md F10; FI-012, FI-070, FI-072 to FI-075): the file of the entries
// written by the server and saved here, the closing and the reopening of a month confirmed in front of the person, the
// budget written for a month and the ones after it, the invoice the firm issued recorded against its fee, the
// accountant's package written in this browser or sent to the accountant after saying where it goes, and the
// accountant's card of the settings. Each act says its outcome in its own line and keeps what was typed when refused;
// every word comes from the server.
import { writeWorkbook, XLSX_TYPE } from "@onejur/documents/xlsx-write";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Dialog } from "../../../ui/dialog.tsx";
import { Field } from "../../../ui/field.tsx";
import { useKeptForm } from "../../../ui/kept-form.ts";
import { SelectField } from "../../../ui/select-field.tsx";
import { ReadDocument, type ReadDocumentActions, type ReadDocumentWords } from "../../../ui/read-document.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { centsOf, money } from "./money.ts";
import { usePanelSaved } from "./register-panel.tsx";
import { accountantPackage, packageFileName, readPackage, type PackageWords } from "./relatorios.ts";

/** What a server action of the reports answers: the refusal's code, or that it was done. */
export interface ReportsActState {
  code: string | null;
  done: boolean;
}

const IDLE: ReportsActState = { code: null, done: false };

/** The words every act's line says. */
export interface ActWords {
  working: string;
  done: string;
  failed: string;
  errors: Record<string, string>;
}

const said = (state: ReportsActState, words: ActWords): string | null =>
  state.code ? (words.errors[state.code] ?? words.failed) : state.done ? words.done : null;

function Outcome({ text, error }: { text: string | null; error: boolean }) {
  if (!text) return null;
  return (
    <p role={error ? "alert" : "status"} className="text-text-primary flex items-center gap-1.5 text-sm">
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${error ? "bg-error" : "bg-success"}`} />
      {text}
    </p>
  );
}

/** Saves bytes as a file in the person's browser. */
function saveFile(bytes: BlobPart, type: string, name: string): void {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

// ---------- The file of the entries (FI-012) ----------

export function EntriesExport({
  view,
  query,
  address,
  words,
}: {
  view: string;
  query: string | null;
  /** Where the server writes the file: the route of the reports. */
  address: string;
  words: { excel: string; pdf: string; working: string; done: string; failed: string; errors: Record<string, string> };
}) {
  const [busy, setBusy] = useState<"xlsx" | "pdf" | null>(null);
  const [line, setLine] = useState<{ text: string; error: boolean } | null>(null);
  const take = async (format: "xlsx" | "pdf") => {
    setBusy(format);
    setLine(null);
    try {
      const response = await fetch(address, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ view, query, format }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { code?: string } | null;
        setLine({ text: (body?.code && words.errors[body.code]) || words.failed, error: true });
        return;
      }
      const name = /filename="([^"]+)"/u.exec(response.headers.get("content-disposition") ?? "")?.[1];
      saveFile(await response.blob(), response.headers.get("content-type") ?? "", name ?? `lancamentos.${format}`);
      setLine({ text: words.done, error: false });
    } catch {
      setLine({ text: words.failed, error: true });
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => void take("xlsx")}>
          {busy === "xlsx" ? words.working : words.excel}
        </Button>
        <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => void take("pdf")}>
          {busy === "pdf" ? words.working : words.pdf}
        </Button>
      </div>
      <Outcome text={line?.text ?? null} error={line?.error ?? false} />
    </div>
  );
}

// ---------- Closing and reopening a month (FI-072) ----------

export function MonthClose({
  month,
  close,
  words,
}: {
  month: string;
  close: (month: string) => Promise<ReportsActState>;
  words: ActWords & { open: string; title: string; lines: string[]; confirm: string; back: string };
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(IDLE);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-1.5">
      <Button className="self-start" onClick={() => setOpen(true)} disabled={pending}>
        {words.open}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={words.title}
        footer={
          <>
            <Button variant="text" onClick={() => setOpen(false)}>
              {words.back}
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const next = await close(month);
                  setState(next);
                  setOpen(false);
                })
              }
            >
              {pending ? words.working : words.confirm}
            </Button>
          </>
        }
      >
        <ul className="text-text-primary flex list-disc flex-col gap-1.5 pl-5 text-sm">
          {words.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Dialog>
      <Outcome text={said(state, words)} error={state.code !== null} />
    </div>
  );
}

export function MonthReopen({
  month,
  reopen,
  words,
}: {
  month: string;
  reopen: (month: string, reason: string) => Promise<ReportsActState>;
  words: ActWords & { open: string; title: string; line: string; reason: string; confirm: string; back: string };
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, setState] = useState(IDLE);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-1.5">
      <Button variant="outline" size="sm" className="self-start" onClick={() => setOpen(true)} disabled={pending}>
        {words.open}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={words.title}
        footer={
          <>
            <Button variant="text" onClick={() => setOpen(false)}>
              {words.back}
            </Button>
            <Button
              disabled={pending || reason.trim().length < 3}
              onClick={() =>
                start(async () => {
                  const next = await reopen(month, reason.trim());
                  setState(next);
                  if (!next.code) setOpen(false);
                })
              }
            >
              {pending ? words.working : words.confirm}
            </Button>
          </>
        }
      >
        <p className="text-text-primary text-sm">{words.line}</p>
        <TextAreaField
          name="motivo"
          label={words.reason}
          value={reason}
          minLength={3}
          maxLength={300}
          onChange={(event) => setReason(event.target.value)}
          error={state.code ? (words.errors[state.code] ?? words.failed) : null}
        />
      </Dialog>
      <Outcome text={state.code ? null : said(state, words)} error={false} />
    </div>
  );
}

// ---------- The budget (FI-070) ----------

export function BudgetEditor({
  month,
  categories,
  save,
  words,
}: {
  month: string;
  categories: { id: string; name: string; kind: string; planned: number }[];
  save: (month: string, months: number, rows: { category: string; cents: number }[]) => Promise<ReportsActState>;
  words: ActWords & {
    open: string;
    title: string;
    line: string;
    months: string;
    monthsOptions: { value: string; label: string }[];
    income: string;
    expense: string;
    invalid: string;
    confirm: string;
    back: string;
  };
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(IDLE);
  const [problem, setProblem] = useState<string | null>(null);
  const { form, pending } = useKeptForm(async (_previous: ReportsActState, data: FormData) => {
    const rows: { category: string; cents: number }[] = [];
    for (const category of categories) {
      const typed = String(data.get(`orcamento-${category.id}`) ?? "").trim();
      if (!typed) continue;
      const cents = centsOf(typed);
      if (cents === null) {
        setProblem(words.invalid);
        return IDLE;
      }
      rows.push({ category: category.id, cents });
    }
    setProblem(null);
    const months = Number(data.get("meses") ?? "1") || 1;
    const next = await save(month, months, rows);
    setState(next);
    if (!next.code) setOpen(false);
    return next;
  }, IDLE);
  const group = (kind: "income" | "expense", title: string) => {
    const of = categories.filter((category) =>
      kind === "income" ? category.kind === "income" : category.kind !== "income",
    );
    if (of.length === 0) return null;
    return (
      <fieldset className="flex flex-col gap-2">
        <legend className="text-text-primary-dark mb-1 text-sm font-bold">{title}</legend>
        {of.map((category) => (
          <Field
            key={category.id}
            name={`orcamento-${category.id}`}
            label={category.name}
            inputMode="decimal"
            defaultValue={category.planned > 0 ? money(category.planned).replace(/^R\$\s?/u, "") : ""}
          />
        ))}
      </fieldset>
    );
  };
  return (
    <div className="flex flex-col gap-1.5">
      <Button variant="outline" size="sm" className="self-start" onClick={() => setOpen(true)}>
        {words.open}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={words.title}
        footer={
          <>
            <Button variant="text" onClick={() => setOpen(false)}>
              {words.back}
            </Button>
            <Button type="submit" form="orcamento" disabled={pending}>
              {pending ? words.working : words.confirm}
            </Button>
          </>
        }
      >
        <form id="orcamento" {...form} className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto">
          <p className="text-text-primary text-sm">{words.line}</p>
          <SelectField name="meses" label={words.months} options={words.monthsOptions} defaultValue="1" />
          {group("income", words.income)}
          {group("expense", words.expense)}
          {problem ? <Outcome text={problem} error /> : null}
          {state.code ? <Outcome text={words.errors[state.code] ?? words.failed} error /> : null}
        </form>
      </Dialog>
      <Outcome text={state.done ? words.done : null} error={false} />
    </div>
  );
}

// ---------- The invoice the firm issued (FI-073) ----------

/** What OneJur read of the invoice, as the reading kept it (the rule nota-fiscal). */
interface InvoiceReadResult {
  isInvoice?: boolean;
  number?: string;
  issuedOn?: string;
  cents?: number;
  taker?: string;
  code?: string;
  note?: string;
}

export function InvoiceRecord({
  entry,
  suggested,
  record,
  reading,
  words,
}: {
  entry: string;
  /** What the fee says, to start the fields from: its value and who paid it, or the invoice already recorded. */
  suggested: {
    cents: number;
    taker: string | null;
    number: string | null;
    issuedOn: string | null;
    code: string | null;
  };
  record: (
    entry: string,
    fields: {
      number: string;
      issuedOn: string;
      cents: number | null;
      taker: string;
      code: string;
      file: string | null;
    },
  ) => Promise<ReportsActState>;
  /** The document first: the invoice's PDF or photo sent, read by OneJur, every field checked by the person. */
  reading: ReadDocumentActions;
  words: ActWords & {
    open: string;
    again: string;
    title: string;
    line: string;
    number: string;
    issuedOn: string;
    value: string;
    taker: string;
    code: string;
    invalid: string;
    confirm: string;
    back: string;
    readMark: string;
    read: ReadDocumentWords;
    readDone: string;
    notInvoice: string;
    otherValue: string;
  };
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(IDLE);
  const [problem, setProblem] = useState<string | null>(null);
  const [file, setFile] = useState<string | null>(null);
  const [read, setRead] = useState<ReadonlySet<string>>(new Set());
  const [values, setValues] = useState({
    number: suggested.number ?? "",
    issuedOn: suggested.issuedOn ?? "",
    value: money(suggested.cents).replace(/^R\$\s?/u, ""),
    taker: suggested.taker ?? "",
    code: suggested.code ?? "",
  });
  const [pending, start] = useTransition();
  const set = (field: keyof typeof values) => (event: { target: { value: string } }) => {
    setValues((now) => ({ ...now, [field]: event.target.value }));
    setRead((now) => new Set([...now].filter((name) => name !== field)));
  };
  const onRead = (result: Record<string, unknown>, fileId: string): string => {
    const got = result as InvoiceReadResult;
    setFile(fileId);
    if (got.isInvoice !== true) return words.notInvoice;
    const filled: Partial<typeof values> = {};
    if (got.number) filled.number = got.number;
    if (got.issuedOn) filled.issuedOn = got.issuedOn;
    if (got.cents && got.cents > 0) filled.value = money(got.cents).replace(/^R\$\s?/u, "");
    if (got.taker) filled.taker = got.taker;
    if (got.code) filled.code = got.code;
    setValues((now) => ({ ...now, ...filled }));
    setRead(new Set(Object.keys(filled)));
    const said = got.cents && got.cents > 0 && got.cents !== suggested.cents ? words.otherValue : words.readDone;
    return [said, got.note].filter(Boolean).join(" ");
  };
  const mark = (field: keyof typeof values) => (read.has(field) ? words.readMark : undefined);
  const save = () => {
    const cents = values.value.trim() ? centsOf(values.value) : null;
    if (values.value.trim() && cents === null) {
      setProblem(words.invalid);
      return;
    }
    setProblem(null);
    start(async () => {
      const next = await record(entry, {
        number: values.number.trim(),
        issuedOn: values.issuedOn,
        cents,
        taker: values.taker.trim(),
        code: values.code.trim(),
        file,
      });
      setState(next);
      if (!next.code) setOpen(false);
    });
  };
  return (
    <div className="flex flex-col gap-1">
      <Button variant="text" size="sm" className="self-start" onClick={() => setOpen(true)}>
        {suggested.number ? words.again : words.open}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={words.title}
        footer={
          <>
            <Button variant="text" onClick={() => setOpen(false)}>
              {words.back}
            </Button>
            <Button disabled={pending || !values.number.trim() || !values.issuedOn} onClick={save}>
              {pending ? words.working : words.confirm}
            </Button>
          </>
        }
      >
        <ReadDocument actions={reading} words={words.read} onRead={onRead} />
        <p className="text-text-primary text-sm">{words.line}</p>
        <Field
          name="numero"
          label={words.number}
          required
          maxLength={40}
          value={values.number}
          onChange={set("number")}
          hint={mark("number")}
        />
        <Field
          name="dia"
          label={words.issuedOn}
          type="date"
          required
          value={values.issuedOn}
          onChange={set("issuedOn")}
          hint={mark("issuedOn")}
        />
        <Field
          name="valor"
          label={words.value}
          inputMode="decimal"
          value={values.value}
          onChange={set("value")}
          hint={mark("value")}
        />
        <Field
          name="tomador"
          label={words.taker}
          maxLength={160}
          value={values.taker}
          onChange={set("taker")}
          hint={mark("taker")}
        />
        <Field
          name="codigo"
          label={words.code}
          maxLength={80}
          value={values.code}
          onChange={set("code")}
          hint={mark("code")}
        />
        {problem ? <Outcome text={problem} error /> : null}
        {state.code ? <Outcome text={words.errors[state.code] ?? words.failed} error /> : null}
      </Dialog>
      <Outcome text={state.done ? words.done : null} error={false} />
    </div>
  );
}

// ---------- The accountant's package (FI-074, FI-075) ----------

export function PackageDownload({
  address,
  month,
  monthSaid,
  words,
}: {
  /** Where the browser reads what the package carries: the route of the reports, with the month. */
  address: string;
  month: string;
  monthSaid: string;
  words: { download: string; working: string; done: string; failed: string; file: string; sheets: PackageWords };
}) {
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<{ text: string; error: boolean } | null>(null);
  const take = async () => {
    setBusy(true);
    setLine(null);
    try {
      const response = await fetch(address, { cache: "no-store" });
      const data = response.ok ? readPackage(await response.json()) : null;
      if (!data) {
        setLine({ text: words.failed, error: true });
        return;
      }
      const bytes = writeWorkbook(accountantPackage(data, words.sheets, monthSaid));
      saveFile(bytes as BlobPart, XLSX_TYPE, packageFileName(words.file, month));
      setLine({ text: words.done, error: false });
    } catch {
      setLine({ text: words.failed, error: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-1.5">
      <Button variant="outline" className="self-start" disabled={busy} onClick={() => void take()}>
        {busy ? words.working : words.download}
      </Button>
      <Outcome text={line?.text ?? null} error={line?.error ?? false} />
    </div>
  );
}

/**
 * The package sent to the accountant after saying where it goes; what came of it is said in the same dialog and stays
 * until the person closes it, never in a line the next read of the page takes away (the review of 2026-12-17,
 * financeiro-28).
 */
export function PackageSend({
  month,
  send,
  words,
}: {
  month: string;
  send: (month: string) => Promise<ReportsActState>;
  words: ActWords & {
    open: string;
    title: string;
    lines: string[];
    confirm: string;
    back: string;
    doneTitle: string;
    understood: string;
  };
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(IDLE);
  const [pending, start] = useTransition();
  const close = () => {
    if (pending) return;
    setOpen(false);
    setState(IDLE);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <Button className="self-start" onClick={() => setOpen(true)} disabled={pending}>
        {words.open}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={state.done ? words.doneTitle : words.title}
        unsaved={false}
        footer={
          state.done ? (
            <Button onClick={close} autoFocus>
              {words.understood}
            </Button>
          ) : (
            <>
              <Button variant="text" onClick={close}>
                {words.back}
              </Button>
              <Button
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    setState(await send(month));
                  })
                }
              >
                {pending ? words.working : words.confirm}
              </Button>
            </>
          )
        }
      >
        {state.done ? (
          <p className="text-text-secondary-dark text-sm">{words.done}</p>
        ) : (
          <>
            <ul className="text-text-primary flex list-disc flex-col gap-1.5 pl-5 text-sm">
              {words.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <Outcome text={state.code ? said(state, words) : null} error />
          </>
        )}
      </Dialog>
    </div>
  );
}

// ---------- The accountant, in the books' settings (FI-075) ----------

/**
 * The accountant written or changed, in the side panel of its card, which closes once it saved and says so beside its
 * button (the review of 2026-12-17, financeiro-15). Taking the accountant away is the card's own act, confirmed first.
 */
export function AccountantForm({
  current,
  save,
  words,
}: {
  current: { name: string; email: string; office: string | null; crc: string | null } | null;
  save: (fields: { name: string; email: string; office: string; crc: string }) => Promise<ReportsActState>;
  words: ActWords & {
    name: string;
    email: string;
    office: string;
    crc: string;
    save: string;
  };
}) {
  const panelSaved = usePanelSaved();
  const { state, pending, form } = useKeptForm(
    async (_previous: ReportsActState, data: FormData) =>
      save({
        name: String(data.get("nome") ?? "").trim(),
        email: String(data.get("email") ?? "").trim(),
        office: String(data.get("escritorio") ?? "").trim(),
        crc: String(data.get("crc") ?? "").trim(),
      }),
    IDLE,
  );
  const seen = useRef(state);
  useEffect(() => {
    if (seen.current === state) return;
    seen.current = state;
    if (state.done) panelSaved?.(words.done);
  }, [state, panelSaved, words.done]);
  const error = (code: string) => (state.code === code ? (words.errors[code] ?? words.failed) : null);
  return (
    <form {...form} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          name="nome"
          label={words.name}
          required
          maxLength={120}
          defaultValue={current?.name ?? ""}
          error={error("accountant_name")}
        />
        <Field
          name="email"
          label={words.email}
          type="email"
          required
          maxLength={254}
          defaultValue={current?.email ?? ""}
          error={error("accountant_email")}
        />
        <Field
          name="escritorio"
          label={words.office}
          maxLength={120}
          defaultValue={current?.office ?? ""}
          error={error("accountant_office")}
        />
        <Field
          name="crc"
          label={words.crc}
          maxLength={20}
          defaultValue={current?.crc ?? ""}
          error={error("accountant_crc")}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? words.working : words.save}
        </Button>
      </div>
      <Outcome
        text={
          state.code && !state.code.startsWith("accountant_")
            ? (words.errors[state.code] ?? words.failed)
            : state.done && !panelSaved
              ? words.done
              : null
        }
        error={state.code !== null && !state.code.startsWith("accountant_")}
      />
    </form>
  );
}
