"use client";

// The import of a statement (FI-014 to FI-016, FI-020): the person chooses the account and the file; an OFX, a CSV or a
// spreadsheet is read here, in the browser, and never sent, only its lines, a page at a time; a PDF is sent for OneJur
// to read, and enters only when it adds up to the balances it prints. What the file brings is said before importing,
// and the import's result after it (new lines, lines the books already had, possible repetitions, lines out of the
// books' days); then OneJur decides the lines by itself, said as its work, and the statement's card says what it
// decided, what waits and the gap with the bank as they land.
import { putSigned } from "@onejur/storage/put";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { SelectField } from "../../../ui/select-field.tsx";
import { StateLine } from "../../../ui/state-line.tsx";
import { byCount, type CountWords } from "./contagem.ts";
import { FileChoice, type FileChoiceWords } from "./file-choice.tsx";
import { money } from "./money.ts";
import { linePages, readStatementFile, type StatementFile } from "./extrato-arquivo.ts";

type Outcome<T> = ({ ok: true } & T) | { ok: false; code: string };

export interface ImportActions {
  begin: (fields: {
    account: string;
    fileName: string;
    sha256: string;
    format: "ofx" | "csv" | "xlsx" | "pdf";
    startsOn?: string | null;
    endsOn?: string | null;
    balance?: { cents: number; on: string } | null;
    fileId?: string | null;
  }) => Promise<Outcome<{ id: string; already: boolean }>>;
  add: (
    statement: string,
    lines: ReturnType<typeof linePages>[number],
  ) => Promise<Outcome<{ added: number; known: number; repeated: number; outside: number }>>;
  finish: (statement: string) => Promise<Outcome<object>>;
  startPdf: (file: {
    name: string;
    mime: string;
    bytes: number;
  }) => Promise<Outcome<{ fileId: string; uploadUrl: string }>>;
  finishPdf: (fileId: string) => Promise<Outcome<object>>;
}

export interface ImportWords {
  account: string;
  file: string;
  fileHint: string;
  read: CountWords;
  fileChoice: FileChoiceWords;
  readPdf: string;
  period: string;
  balance: string;
  start: string;
  sending: string;
  sendingPdf: string;
  done: string;
  doneAlready: string;
  donePdf: string;
  /** What the import came to, each count with its singular. */
  counts: { added: CountWords; known: CountWords; repeated: CountWords };
  outside: CountWords;
  deciding: string;
  readingPdf: string;
  another: string;
  problems: Record<string, string>;
  errors: Record<string, string>;
  failed: string;
}

type Stage =
  | { kind: "idle" }
  | { kind: "read"; file: File; read: Extract<StatementFile, { ok: true }> }
  | { kind: "sending"; sent: number; pages: number; pdf: boolean }
  | {
      kind: "done";
      pdf: boolean;
      already: boolean;
      added: number;
      known: number;
      repeated: number;
      outside: number;
    };

const DAY = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const dayOf = (iso: string | null) => (iso ? DAY.format(new Date(`${iso}T00:00:00Z`)) : "");

export function StatementImport({
  accounts,
  account,
  words,
  actions,
}: {
  accounts: { id: string; name: string }[];
  account: string | null;
  words: ImportWords;
  actions: ImportActions;
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState(account ?? accounts[0]?.id ?? "");
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const refuse = (code: string) => {
    setError(words.errors[code] ?? words.problems[code] ?? words.failed);
    setStage({ kind: "idle" });
  };

  const importStatement = (file: File, read: Extract<StatementFile, { ok: true }>) =>
    start(async () => {
      setError(null);
      if (read.format === "pdf") {
        setStage({ kind: "sending", sent: 0, pages: 1, pdf: true });
        const started = await actions.startPdf({ name: read.fileName, mime: "application/pdf", bytes: read.bytes });
        if (!started.ok) return refuse(started.code);
        const put = await putSigned(started.uploadUrl, file, "application/pdf");
        if (!put.ok) return refuse("upload_failed");
        const finished = await actions.finishPdf(started.fileId);
        if (!finished.ok) return refuse(finished.code);
        const begun = await actions.begin({
          account: chosen,
          fileName: read.fileName,
          sha256: read.sha256,
          format: "pdf",
          fileId: started.fileId,
        });
        if (!begun.ok) return refuse(begun.code);
        setStage({ kind: "done", pdf: true, already: begun.already, added: 0, known: 0, repeated: 0, outside: 0 });
        router.refresh();
        return;
      }
      const begun = await actions.begin({
        account: chosen,
        fileName: read.fileName,
        sha256: read.sha256,
        format: read.format,
        startsOn: read.statement.startsOn,
        endsOn: read.statement.endsOn,
        balance: read.statement.balance,
      });
      if (!begun.ok) return refuse(begun.code);
      if (begun.already) {
        setStage({ kind: "done", pdf: false, already: true, added: 0, known: 0, repeated: 0, outside: 0 });
        router.refresh();
        return;
      }
      const pages = linePages(read.statement.lines);
      const sum = { added: 0, known: 0, repeated: 0, outside: 0 };
      for (const [index, page] of pages.entries()) {
        setStage({ kind: "sending", sent: index, pages: pages.length, pdf: false });
        const added = await actions.add(begun.id, page);
        if (!added.ok) return refuse(added.code);
        sum.added += added.added;
        sum.known += added.known;
        sum.repeated += added.repeated;
        sum.outside += added.outside;
      }
      const finished = await actions.finish(begun.id);
      if (!finished.ok) return refuse(finished.code);
      setStage({ kind: "done", pdf: false, already: false, ...sum });
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="account"
          label={words.account}
          value={chosen}
          disabled={pending}
          onChange={(event) => setChosen(event.target.value)}
          options={accounts.map((a) => ({ value: a.id, label: a.name }))}
        />
        <FileChoice
          label={words.file}
          hint={words.fileHint}
          accept=".ofx,.csv,.txt,.xlsx,.pdf,application/pdf,text/csv"
          disabled={pending}
          words={words.fileChoice}
          onPick={(file) => {
            setError(null);
            if (!file) return setStage({ kind: "idle" });
            start(async () => {
              const read = await readStatementFile(file);
              if (!read.ok) return refuse(read.code);
              setStage({ kind: "read", file, read });
            });
          }}
        />
      </div>

      {stage.kind === "read" ? (
        <div className="border-grey-100 flex flex-col gap-3 rounded-md border p-4">
          {stage.read.format === "pdf" ? (
            <p className="text-text-primary text-sm">{fillTemplate(words.readPdf, { name: stage.read.fileName })}</p>
          ) : (
            <>
              <p className="text-text-primary text-sm font-semibold">
                {fillTemplate(byCount(words.read, stage.read.statement.lines.length), {
                  count: stage.read.statement.lines.length,
                  name: stage.read.fileName,
                })}
              </p>
              {stage.read.statement.startsOn ? (
                <p className="text-text-secondary-dark text-sm">
                  {fillTemplate(words.period, {
                    from: dayOf(stage.read.statement.startsOn),
                    to: dayOf(stage.read.statement.endsOn),
                  })}
                </p>
              ) : null}
              {stage.read.statement.balance ? (
                <p className="text-text-secondary-dark text-sm">
                  {fillTemplate(words.balance, {
                    value: money(stage.read.statement.balance.cents),
                    day: dayOf(stage.read.statement.balance.on),
                  })}
                </p>
              ) : null}
            </>
          )}
          <div>
            <Button
              disabled={pending || !chosen}
              onClick={() => (stage.kind === "read" ? importStatement(stage.file, stage.read) : undefined)}
            >
              {words.start}
            </Button>
          </div>
        </div>
      ) : null}

      {stage.kind === "sending" ? (
        <StateLine
          doing={stage.pdf ? words.sendingPdf : words.sending}
          progress={stage.pdf ? undefined : `${stage.sent + 1}/${stage.pages}`}
        />
      ) : null}

      {stage.kind === "done" ? (
        <div className="flex flex-col gap-3" role="status">
          {stage.pdf ? (
            <>
              <p className="text-text-primary text-sm font-semibold">
                {stage.already ? words.doneAlready : words.donePdf}
              </p>
              {stage.already ? null : <StateLine doing={words.readingPdf} />}
            </>
          ) : stage.already ? (
            <p className="text-text-primary text-sm font-semibold">{words.doneAlready}</p>
          ) : (
            <>
              <p className="text-text-primary text-sm font-semibold">{words.done}</p>
              <p className="text-text-secondary-dark text-sm">
                {(
                  [
                    [words.counts.added, stage.added],
                    [words.counts.known, stage.known],
                    [words.counts.repeated, stage.repeated],
                  ] as const
                )
                  .map(([said, count]) => fillTemplate(byCount(said, count), { count }))
                  .join(" · ")}
              </p>
              {stage.outside > 0 ? (
                <p className="text-text-secondary-dark text-sm">
                  {fillTemplate(byCount(words.outside, stage.outside), { count: stage.outside })}
                </p>
              ) : null}
              {stage.added > 0 ? <StateLine doing={words.deciding} /> : null}
            </>
          )}
          <div>
            <Button variant="outline" size="sm" onClick={() => setStage({ kind: "idle" })}>
              {words.another}
            </Button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-text-primary text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
