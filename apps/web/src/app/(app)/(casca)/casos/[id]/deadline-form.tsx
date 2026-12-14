"use client";

// A deadline written for a lawsuit of the case (parity TB-046): the act, which brings its days and counting (or a name,
// days and counting of the person's own), and the day the term runs from; OneJur counts it by the court's calendar.
// What came of it is said here; what was typed is kept when the server refuses.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { DeadlineAct } from "../../../../../domains/tribunais/index.ts";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { saveDeadlineAction } from "../../prazos/actions.ts";

export interface DeadlineFormWords {
  open: string;
  lawsuit: string;
  act: string;
  actOther: string;
  title: string;
  days: string;
  counting: string;
  business: string;
  calendar: string;
  startOn: string;
  startHint: string;
  save: string;
  saving: string;
  saved: string;
  back: string;
  failed: string;
  errors: Record<string, string>;
}

export function DeadlineForm({
  caseId,
  lawsuits,
  acts,
  words,
}: {
  caseId: string;
  lawsuits: { id: string; label: string }[];
  acts: DeadlineAct[];
  words: DeadlineFormWords;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [lawsuit, setLawsuit] = useState(lawsuits[0]?.id ?? "");
  const [act, setAct] = useState(acts[0]?.slug ?? "");
  const [title, setTitle] = useState("");
  const [days, setDays] = useState("");
  const [counting, setCounting] = useState<"business" | "calendar">("business");
  const [startOn, setStartOn] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const own = act === "";
  const ready = lawsuit && startOn && (!own || (title.trim().length >= 2 && Number(days) >= 1));
  if (!open) {
    return (
      <span className="flex flex-col gap-2">
        <span>
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            {words.open}
          </Button>
        </span>
        {said ? (
          <p className="text-text-primary m-0 text-sm" role="status">
            {said}
          </p>
        ) : null}
      </span>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {lawsuits.length > 1 ? (
        <SelectField
          name="processo"
          label={words.lawsuit}
          value={lawsuit}
          options={lawsuits.map((l) => ({ value: l.id, label: l.label }))}
          onChange={(e) => setLawsuit(e.target.value)}
        />
      ) : null}
      <SelectField
        name="ato"
        label={words.act}
        value={act}
        options={[
          ...acts.map((a) => ({ value: a.slug, label: `${a.name} · ${a.days}` })),
          { value: "", label: words.actOther },
        ]}
        onChange={(e) => setAct(e.target.value)}
      />
      {own ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field
            name="nome"
            label={words.title}
            value={title}
            maxLength={160}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Field
            name="dias"
            label={words.days}
            type="number"
            min={1}
            max={365}
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
          <SelectField
            name="contagem"
            label={words.counting}
            value={counting}
            options={[
              { value: "business", label: words.business },
              { value: "calendar", label: words.calendar },
            ]}
            onChange={(e) => setCounting(e.target.value === "calendar" ? "calendar" : "business")}
          />
        </div>
      ) : null}
      <Field
        name="corre-de"
        label={words.startOn}
        hint={words.startHint}
        type="date"
        value={startOn}
        onChange={(e) => setStartOn(e.target.value)}
      />
      <span className="flex flex-wrap gap-2">
        <Button
          disabled={busy || !ready}
          onClick={async () => {
            setBusy(true);
            setSaid(null);
            const result = await saveDeadlineAction(caseId, {
              lawsuit,
              act: own ? null : act,
              title: own ? title : "",
              days: own ? Number(days) : null,
              counting: own ? counting : null,
              startOn,
              publication: null,
            }).catch(() => ({ code: "failed" as string | null }));
            setBusy(false);
            if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
            setOpen(false);
            setTitle("");
            setDays("");
            setStartOn("");
            setSaid(words.saved);
            start(() => router.refresh());
          }}
        >
          {busy ? words.saving : words.save}
        </Button>
        <Button variant="text" disabled={busy} onClick={() => setOpen(false)}>
          {words.back}
        </Button>
      </span>
      {said ? (
        <p className="text-text-primary m-0 text-sm" role="status">
          {said}
        </p>
      ) : null}
    </div>
  );
}
