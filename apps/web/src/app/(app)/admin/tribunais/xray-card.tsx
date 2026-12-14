"use client";

// The X-ray of an OAB registration (parity TB-035): the operator names a registration and the days, the worker reads
// the DJEN, and the counts come back here: communications, lawsuits, by court, kind, month and class. Never a text.
import { useState } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { askXrayAction, readXrayAction } from "./actions.ts";

type Counts = {
  communications: number;
  lawsuits: number;
  byCourt: Record<string, number>;
  byKind: Record<string, number>;
  byMonth: Record<string, number>;
  byClass: Record<string, number>;
};

export interface XrayWords {
  uf: string;
  number: string;
  days: string;
  ask: string;
  reading: string;
  failed: string;
  communications: string;
  lawsuits: string;
  byCourt: string;
  byKind: string;
  byMonth: string;
  byClass: string;
  errors: Record<string, string>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Tally({ title, values }: { title: string; values: Record<string, number> }) {
  const entries = Object.entries(values);
  if (entries.length === 0) return null;
  return (
    <section className="flex flex-col gap-1">
      <h4 className="text-text-primary m-0 text-sm font-semibold">{title}</h4>
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-sm">
        {entries.map(([key, count]) => (
          <li key={key} className="text-text-secondary-dark flex justify-between gap-4">
            <span>{key}</span>
            <span className="text-text-primary font-semibold">{count}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function XrayCard({ words }: { words: XrayWords }) {
  const [uf, setUf] = useState("");
  const [number, setNumber] = useState("");
  const [days, setDays] = useState("7");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const ask = async () => {
    setBusy(true);
    setSaid(words.reading);
    setCounts(null);
    const asked = await askXrayAction(uf, number, Number(days)).catch(() => ({ code: "failed" }) as { code: string });
    if (asked.code || !("id" in asked) || !asked.id) {
      setBusy(false);
      return setSaid(words.errors[asked.code ?? "failed"] ?? words.failed);
    }
    for (let round = 0; round < 60; round += 1) {
      await sleep(2000);
      const read = await readXrayAction(asked.id).catch(() => null);
      if (read?.state === "read" && read.counts) {
        setCounts(read.counts);
        setSaid(null);
        setBusy(false);
        return;
      }
      if (read?.state === "failed" || read?.code) break;
    }
    setBusy(false);
    setSaid(words.failed);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field
          name="xray-uf"
          label={words.uf}
          value={uf}
          maxLength={2}
          onChange={(e) => setUf(e.target.value.toUpperCase())}
        />
        <Field
          name="xray-numero"
          label={words.number}
          value={number}
          maxLength={10}
          onChange={(e) => setNumber(e.target.value)}
        />
        <Field
          name="xray-dias"
          label={words.days}
          type="number"
          min={1}
          max={30}
          value={days}
          onChange={(e) => setDays(e.target.value)}
        />
        <Button disabled={busy || uf.length !== 2 || !number.trim()} onClick={() => void ask()}>
          {busy ? words.reading : words.ask}
        </Button>
      </div>
      {said ? (
        <p className="text-text-primary m-0 text-sm" role="status">
          {said}
        </p>
      ) : null}
      {counts ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <p className="text-text-primary m-0 text-sm sm:col-span-2">
            {words.communications.replace("{count}", String(counts.communications))} ·{" "}
            {words.lawsuits.replace("{count}", String(counts.lawsuits))}
          </p>
          <Tally title={words.byCourt} values={counts.byCourt} />
          <Tally title={words.byKind} values={counts.byKind} />
          <Tally title={words.byMonth} values={counts.byMonth} />
          <Tally title={words.byClass} values={counts.byClass} />
        </div>
      ) : null}
    </div>
  );
}
