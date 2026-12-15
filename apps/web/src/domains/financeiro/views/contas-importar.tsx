"use client";

// The open bills of the system the firm used before (FI-031): a CSV or a spreadsheet read here, in the browser, and
// never sent, only its lines; which column is which found by the names systems give them; the way of the money by its
// column, a negative value, or what the person says for the whole file. What the file brings is said before anything
// is written (to pay, to receive, with a lawsuit, late, left out and why); then the lines go in calls of 500, and what
// came of them is said: opened, already opened by an earlier import (the same file twice opens nothing twice), left
// out.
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
import { legacyNumbers, type LegacyDirection, type LegacyRead } from "./contas-legado.ts";
import { money } from "./money.ts";

export interface ImportBillsWords {
  file: string;
  fileHint: string;
  way: string;
  ways: { pay: string; receive: string };
  wayHint: string;
  wayChoose: string;
  brings: string;
  pay: string;
  receive: string;
  withCase: string;
  late: string;
  refused: string;
  send: string;
  sending: string;
  done: string;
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
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {words.file}
        <input
          type="file"
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="text-sm font-normal"
          onChange={(event) => {
            const picked = event.target.files?.[0];
            if (picked) void choose(picked);
          }}
        />
        <span className="text-text-muted text-xs font-normal">{words.fileHint}</span>
      </label>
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
            <p className="text-text-secondary-dark">{fill(words.late, { count: numbers.late })}</p>
          ) : null}
          {numbers.refused > 0 ? (
            <p className="text-text-secondary-dark">{fill(words.refused, { count: numbers.refused })}</p>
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
                setSaid({ text: fill(words.done, total), error: false });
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
