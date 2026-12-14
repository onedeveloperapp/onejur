"use client";

// Who goes to a hearing with no account in OneJur (parity TB-050, TB-111): the firm's list, made where a hearing is
// given someone new. Each is corrected here (the next guide goes to the number corrected) or taken off the list once no
// scheduled hearing has them going. What came of each act is said in its row; what was typed is kept when refused.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { removeContactAction, saveContactAction } from "./actions.ts";

export interface ContactRow {
  id: string;
  name: string;
  phone: string;
  /** The scheduled hearings they go to, and the next one's day, already written. */
  goes: string | null;
  removable: boolean;
}

export interface ContactWords {
  fix: string;
  remove: string;
  removeLine: string;
  confirm: string;
  name: string;
  phone: string;
  save: string;
  saved: string;
  back: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
}

const phoneShown = (phone: string) => {
  const local = phone.startsWith("55") ? phone.slice(2) : phone;
  return local.length === 11
    ? `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`
    : `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
};

function Row({ row, words }: { row: ContactRow; words: ContactWords }) {
  const router = useRouter();
  const [mode, setMode] = useState<"show" | "fix" | "remove">("show");
  const [name, setName] = useState(row.name);
  const [phone, setPhone] = useState(phoneShown(row.phone));
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const run = async (act: () => Promise<{ code: string | null }>, ok: string) => {
    setBusy(true);
    setSaid(null);
    const result = await act().catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    setMode("show");
    setSaid(ok);
    start(() => router.refresh());
  };
  return (
    <li className="border-grey-100 flex flex-col gap-2 border-t py-3 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-text-primary truncate font-semibold">{row.name}</span>
          <span className="text-text-muted text-sm">
            {[phoneShown(row.phone), row.goes].filter(Boolean).join(" · ")}
          </span>
        </div>
        {mode === "show" ? (
          <span className="flex gap-2">
            <Button size="sm" variant="text" onClick={() => setMode("fix")}>
              {words.fix}
            </Button>
            {row.removable ? (
              <Button size="sm" variant="text" onClick={() => setMode("remove")}>
                {words.remove}
              </Button>
            ) : null}
          </span>
        ) : null}
      </div>
      {mode === "fix" ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field
            name={`nome-${row.id}`}
            label={words.name}
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
          />
          <Field
            name={`whatsapp-${row.id}`}
            label={words.phone}
            inputMode="tel"
            value={phone}
            maxLength={30}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Button
            size="sm"
            disabled={busy}
            onClick={() => void run(() => saveContactAction({ contact: row.id, name, phone }), words.saved)}
          >
            {busy ? words.working : words.save}
          </Button>
          <Button size="sm" variant="text" disabled={busy} onClick={() => setMode("show")}>
            {words.back}
          </Button>
        </div>
      ) : null}
      {mode === "remove" ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-text-primary text-sm">{words.removeLine}</span>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void run(() => removeContactAction(row.id), "")}
          >
            {busy ? words.working : words.confirm}
          </Button>
          <Button size="sm" variant="text" disabled={busy} onClick={() => setMode("show")}>
            {words.back}
          </Button>
        </div>
      ) : null}
      {said ? (
        <span role="status" className="text-text-secondary-dark text-sm">
          {said}
        </span>
      ) : null}
    </li>
  );
}

export function ContactsList({ rows, words }: { rows: ContactRow[]; words: ContactWords }) {
  return (
    <ul className="flex flex-col">
      {rows.map((row) => (
        <Row key={row.id} row={row} words={words} />
      ))}
    </ul>
  );
}
