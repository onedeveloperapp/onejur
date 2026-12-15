"use client";

// The board's columns (parity TR-028), for who decides for the firm: each with its name and its stage (what OneJur
// moves its own work by, and where a task is done), in the order of the board; a column added, renamed, moved or taken
// out, at most eight, a column of A fazer and one of Feito always kept. A column with tasks never leaves: the database
// refuses it, and the panel says so.
import { TASK_LIMITS, TASK_MINIMUMS, TASK_STAGES, type TaskStage } from "@onejur/rules/tarefa";
import { ArrowDownIcon, ArrowUpIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Field } from "../../../ui/field.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import type { TaskColumn } from "./types.ts";

type Row = { id: string | null; name: string; stage: TaskStage };

export function ColumnsButton({
  label,
  columns,
  save,
  words,
}: {
  label: string;
  columns: TaskColumn[];
  save: (columns: Row[]) => Promise<{ code: string | null }>;
  words: Record<string, string>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open ? <ColumnsPanel columns={columns} save={save} words={words} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function ColumnsPanel({
  columns,
  save,
  words,
  onClose,
}: {
  columns: TaskColumn[];
  save: (columns: Row[]) => Promise<{ code: string | null }>;
  words: Record<string, string>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(columns.map((c) => ({ id: c.id, name: c.name, stage: c.stage })));
  const [said, setSaid] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const w = (key: string) => words[key] ?? key;
  const set = (index: number, change: Partial<Row>) =>
    setRows((list) => list.map((row, at) => (at === index ? { ...row, ...change } : row)));
  const move = (index: number, by: number) =>
    setRows((list) => {
      const next = [...list];
      const [row] = next.splice(index, 1);
      next.splice(index + by, 0, row!);
      return next;
    });
  return (
    <Drawer
      title={w("columns.title")}
      closeLabel={w("panel.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
      onClose={onClose}
      footer={
        <Button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const clean = rows.map((row) => ({ ...row, name: row.name.replace(/\s+/gu, " ").trim() }));
              if (clean.some((row) => row.name.length < TASK_MINIMUMS.columnName)) {
                setSaid(w("error.columns"));
                return;
              }
              const result = await save(clean).catch(() => ({ code: "failed" }));
              if (result.code) {
                setSaid(words[`error.${result.code}`] ?? w("error.failed"));
                return;
              }
              router.refresh();
              onClose();
            })
          }
        >
          {w("columns.save")}
        </Button>
      }
    >
      <p className="text-text-muted text-sm">{w("columns.line")}</p>
      {said ? (
        <p role="alert" className="text-text-primary flex items-center gap-2 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {said}
        </p>
      ) : null}
      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {rows.map((row, index) => (
          <li key={row.id ?? `nova-${index}`} className="border-grey-100 flex flex-col gap-2 rounded-lg border p-3">
            <div className="flex flex-wrap items-end gap-3">
              <Field
                name={`coluna-${index}`}
                label={w("columns.name")}
                value={row.name}
                maxLength={TASK_LIMITS.columnName}
                onChange={(event) => set(index, { name: event.target.value })}
                className="min-w-0 flex-1"
              />
              <SelectField
                name={`estagio-${index}`}
                label={w("columns.stage")}
                value={row.stage}
                options={TASK_STAGES.map((stage) => ({ value: stage, label: w(`columns.stage.${stage}`) }))}
                onChange={(event) => set(index, { stage: event.target.value as TaskStage })}
              />
            </div>
            <span className="flex gap-1">
              <Button
                variant="text"
                size="sm"
                aria-label={w("pops.up")}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                <ArrowUpIcon size={16} aria-hidden />
              </Button>
              <Button
                variant="text"
                size="sm"
                aria-label={w("pops.down")}
                disabled={index === rows.length - 1}
                onClick={() => move(index, 1)}
              >
                <ArrowDownIcon size={16} aria-hidden />
              </Button>
              <Button
                variant="text"
                size="sm"
                disabled={rows.length === 1}
                onClick={() => setRows((list) => list.filter((_, at) => at !== index))}
              >
                {w("columns.remove")}
              </Button>
            </span>
          </li>
        ))}
      </ol>
      {rows.length < TASK_LIMITS.columns ? (
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRows((list) => [...list, { id: null, name: "", stage: "doing" }])}
          >
            {w("columns.add")}
          </Button>
        </div>
      ) : null}
    </Drawer>
  );
}
