"use client";

// The firm's estimates of OneJur's work (TR-050), for who decides for it: the minutes a person would take for each kind
// done (blank keeps OneJur's) and the average cost of an hour, in a panel at the side whose button saves and closes.
// Saved together; what was typed stays when refused, and the panel's guard asks before closing on it.
import { XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Button } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { Drawer } from "../../../../ui/drawer.tsx";
import { Field } from "../../../../ui/field.tsx";
import { fillTemplate } from "../../../../ui/fill-template.ts";
import { saveEstimatesAction } from "./actions.ts";

export interface EstimatesWords {
  title: string;
  hint: string;
  open: string;
  cost: string;
  costHint: string;
  /** "OneJur: {minutes} min". */
  defaultLine: string;
  save: string;
  saved: string;
  working: string;
  close: string;
  failed: string;
  errors: Record<string, string>;
}

interface Row {
  kind: string;
  label: string;
  defaultMinutes: number;
  firmMinutes: number | null;
}

const said = (value: number | null) => (value === null ? "" : String(value).replace(".", ","));

export function EstimatesPanel({
  kinds,
  costCents,
  words,
}: {
  kinds: Row[];
  costCents: number | null;
  words: EstimatesWords;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [minutes, setMinutes] = useState<Record<string, string>>(() =>
    Object.fromEntries(kinds.map((row) => [row.kind, said(row.firmMinutes)])),
  );
  const [cost, setCost] = useState(costCents === null ? "" : (costCents / 100).toFixed(2).replace(".", ","));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [, start] = useTransition();
  const save = async () => {
    const changed: Record<string, number | null> = {};
    for (const row of kinds) {
      const typed = (minutes[row.kind] ?? "").trim().replace(",", ".");
      const value = typed === "" ? null : Number(typed);
      if (value !== null && !Number.isFinite(value)) return setMessage(words.errors.minutes_invalid ?? words.failed);
      if (value !== row.firmMinutes) changed[row.kind] = value;
    }
    const typedCost = cost.trim().replace(/\./gu, "").replace(",", ".");
    const cents = typedCost === "" ? null : Math.round(Number(typedCost) * 100);
    if (cents !== null && !Number.isFinite(cents)) return setMessage(words.errors.cost_invalid ?? words.failed);
    setBusy(true);
    setMessage(null);
    const result = await saveEstimatesAction({
      minutes: changed,
      setCost: cents !== costCents,
      costCents: cents,
    }).catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setMessage(words.errors[result.code] ?? words.failed);
    setMessage(words.saved);
    setOpen(false);
    start(() => router.refresh());
  };
  const fields = (
    <>
      <p className="text-text-secondary-dark m-0 text-sm">{words.hint}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {kinds.map((row) => (
          <Field
            key={row.kind}
            name={`minutos-${row.kind}`}
            label={row.label}
            hint={fillTemplate(words.defaultLine, { minutes: said(row.defaultMinutes) })}
            inputMode="decimal"
            value={minutes[row.kind] ?? ""}
            maxLength={5}
            onChange={(event) => setMinutes({ ...minutes, [row.kind]: event.target.value })}
          />
        ))}
      </div>
      <Field
        name="custo-hora"
        label={words.cost}
        hint={words.costHint}
        inputMode="decimal"
        value={cost}
        maxLength={12}
        onChange={(event) => setCost(event.target.value)}
      />
    </>
  );
  return (
    <Card>
      <CardTitle hint={words.hint}>{words.title}</CardTitle>
      <Button
        variant="outline"
        className="self-start"
        onClick={() => {
          setMessage(null);
          setOpen(true);
        }}
      >
        {words.open}
      </Button>
      {message && !open ? (
        <span role="status" className="text-text-secondary-dark text-sm">
          {message}
        </span>
      ) : null}
      {open
        ? createPortal(
            <Drawer
              wide
              title={words.title}
              closeLabel={words.close}
              closeIcon={<XIcon size={20} aria-hidden />}
              onClose={busy ? () => {} : () => setOpen(false)}
              footer={
                <>
                  {message ? (
                    <span role="status" className="text-text-secondary-dark text-sm">
                      {message}
                    </span>
                  ) : null}
                  <span className="flex flex-wrap gap-2">
                    <Button disabled={busy} onClick={() => void save()}>
                      {busy ? words.working : words.save}
                    </Button>
                  </span>
                </>
              }
            >
              {fields}
            </Drawer>,
            document.body,
          )
        : null}
    </Card>
  );
}
