"use client";

// The open bills of the system the firm used before (FI-031): a CSV or a spreadsheet read here, in the browser, and
// never sent, only its lines; which column is which found by the names systems give them; the way of the money by its
// column, a negative value, or what the person says for the whole file. What the file brings is said before anything
// is written (to pay, to receive, with a lawsuit, late, left out and why); then the lines go in calls of 500, and what
// came of them is said: opened, already opened by an earlier import (the same file twice opens nothing twice), left
// out. Each count says its singular, and the lines left out are listed with their line in the file and why, so the
// person can mend the spreadsheet (the review of 2026-12-17, financeiro-14 and -19).
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import {
  IMPORT_LINES_PER_CALL,
  legacyLines,
  readLegacyFile,
  type LegacyFile,
  type LegacyLine,
} from "./contas-arquivo.ts";
import { byCount, type CountWords } from "./contagem.ts";
import { legacyNumbers, type LegacyDirection, type LegacyProblem, type LegacyRead } from "./contas-legado.ts";
import { FileChoice, type FileChoiceWords } from "./file-choice.tsx";
import { money } from "./money.ts";

export interface ImportBillsWords {
  file: string;
  fileHint: string;
  fileChoice: FileChoiceWords;
  way: string;
  ways: { pay: string; receive: string };
  wayHint: string;
  wayChoose: string;
  brings: string;
  pay: string;
  receive: string;
  withCase: string;
  late: CountWords;
  refused: CountWords;
  /** One line left out: "Linha {line}: {why}". */
  refusedLine: string;
  lineProblems: Record<LegacyProblem, string>;
  send: string;
  sending: string;
  done: { created: CountWords; exists: CountWords; refused: CountWords };
  problems: Record<string, string>;
  errors: Record<string, string>;
  failed: string;
}

type Outcome = { code: string | null; batch: string | null; created: number; exists: number; refused: number };

export interface ImportBillsActions {
  add: (input: {
    batch: string | null;
    file: string;
    lines: (LegacyLine | { line: number; problem: string })[];
  }) => Promise<Outcome>;
}

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/gu, (whole, name: string) => (name in values ? String(values[name]) : whole));

export function ImportBills({
  today,
  words,
  actions,
}: {
  today: string;
  words: ImportBillsWords;
  actions: ImportBillsActions;
}) {
  const router = useRouter();
  const [file, setFile] = useState<Extract<LegacyFile, { ok: true }> | null>(null);
  const [fallback, setFallback] = useState<LegacyDirection | "">("");
  const [read, setRead] = useState<{ read: LegacyRead; lines: LegacyLine[] } | null>(null);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();

  const choose = async (picked: File) => {
    setSaid(null);
    setRead(null);
    const opened = await readLegacyFile(picked);
    if (!opened.ok) {
      setFile(null);
      setSaid({ text: words.problems[opened.code] ?? words.failed, error: true });
      return;
    }
    setFile(opened);
    setRead(await legacyLines(opened, null, today));
  };

  const numbers = read ? legacyNumbers(read.read, today) : null;
  const needsWay = Boolean(file && file.columns.direction === null);

  return (
    <div className="flex flex-col gap-4">
      <FileChoice
        label={words.file}
        hint={words.fileHint}
        accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        disabled={pending}
        chosen={file?.fileName ?? null}
        words={words.fileChoice}
        onPick={(picked) => {
          if (picked) void choose(picked);
        }}
      />
      {needsWay && file ? (
        <SelectField
          name="way"
          label={words.way}
          hint={words.wayHint}
          placeholder={words.wayChoose}
          value={fallback}
          onChange={async (event) => {
            const value = event.target.value as LegacyDirection | "";
            setFallback(value);
            setRead(await legacyLines(file, value || null, today));
          }}
          options={[
            { value: "pay", label: words.ways.pay },
            { value: "receive", label: words.ways.receive },
          ]}
        />
      ) : null}
      {numbers ? (
        <div className="border-grey-100 flex flex-col gap-1 rounded-lg border p-4 text-sm">
          <p className="text-text-primary font-semibold">{words.brings}</p>
          <p className="text-text-secondary-dark">
            {fill(words.pay, { count: numbers.pay.count, amount: money(numbers.pay.cents) })}
          </p>
          <p className="text-text-secondary-dark">
            {fill(words.receive, { count: numbers.receive.count, amount: money(numbers.receive.cents) })}
          </p>
          {numbers.withCase > 0 ? (
            <p className="text-text-secondary-dark">{fill(words.withCase, { count: numbers.withCase })}</p>
          ) : null}
          {numbers.late > 0 ? (
            <p className="text-text-secondary-dark">
              {fill(byCount(words.late, numbers.late), { count: numbers.late })}
            </p>
          ) : null}
          {numbers.refused > 0 && read ? (
            <details>
              <summary className="text-text-secondary-dark cursor-pointer">
                {fill(byCount(words.refused, numbers.refused), { count: numbers.refused })}
              </summary>
              <ul className="text-text-secondary-dark mt-1 flex flex-col gap-0.5 pl-4 text-xs">
                {read.read.refused.slice(0, 200).map((r) => (
                  <li key={r.line}>
                    {fill(words.refusedLine, { line: r.line + 1, why: words.lineProblems[r.problem] ?? r.problem })}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ) : null}
      {read && file && read.lines.length + read.read.refused.length > 0 ? (
        <div>
          <Button
            disabled={pending || (needsWay && !fallback && read.lines.length === 0)}
            onClick={() =>
              start(async () => {
                const all: (LegacyLine | { line: number; problem: string })[] = [
                  ...read.lines,
                  ...read.read.refused.map((r) => ({ line: r.line, problem: r.problem })),
                ].sort((a, b) => a.line - b.line);
                let batch: string | null = null;
                const total = { created: 0, exists: 0, refused: 0 };
                for (let at = 0; at < all.length; at += IMPORT_LINES_PER_CALL) {
                  const result = await actions.add({
                    batch,
                    file: file.fileName,
                    lines: all.slice(at, at + IMPORT_LINES_PER_CALL),
                  });
                  if (result.code) {
                    setSaid({ text: words.errors[result.code] ?? words.failed, error: true });
                    router.refresh();
                    return;
                  }
                  batch = result.batch;
                  total.created += result.created;
                  total.exists += result.exists;
                  total.refused += result.refused;
                }
                const done = [
                  fill(byCount(words.done.created, total.created), { count: total.created }),
                  fill(byCount(words.done.exists, total.exists), { count: total.exists }),
                  fill(byCount(words.done.refused, total.refused), { count: total.refused }),
                ].join(", ");
                setSaid({ text: `${done}.`, error: false });
                setRead(null);
                setFile(null);
                router.refresh();
              })
            }
          >
            {pending ? words.sending : words.send}
          </Button>
        </div>
      ) : null}
      {said ? (
        <p role={said.error ? "alert" : "status"} className="text-text-primary text-sm">
          {said.text}
        </p>
      ) : null}
    </div>
  );
}
