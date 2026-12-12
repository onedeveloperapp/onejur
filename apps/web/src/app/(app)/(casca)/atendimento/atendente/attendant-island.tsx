"use client";

// The acts of the Atendente page (parity AT-025, AT-028): the assistant's name saved with how it will present itself
// said beside it, and a colleague added or changed with the areas OneJur refers them in. What is typed stays when the
// database refuses; the outcome is said where the person acted.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { ToggleChip } from "../../../../../ui/toggle-chip.tsx";
import { saveAttendantAction, saveColleagueAction, type ColleagueInput } from "./actions.ts";

type Words = Record<string, string>;

function Said({ text }: { text: string | null }) {
  return text ? (
    <p role="status" className="text-text-primary m-0 text-sm">
      {text}
    </p>
  ) : null;
}

export function AttendantName({ current, words, errors }: { current: string | null; words: Words; errors: Words }) {
  const router = useRouter();
  const [name, setName] = useState(current ?? "");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const save = async () => {
    setBusy(true);
    setSaid(null);
    const done = await saveAttendantAction(name).catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setSaid(done && !done.ok ? (errors[done.code] ?? words.failed!) : words.failed!);
    setSaid(words.saved!);
    start(() => router.refresh());
  };
  return (
    <div className="flex flex-col gap-3">
      <Field
        name="atendente"
        label={words.label!}
        hint={words.hint}
        value={name}
        maxLength={40}
        onChange={(event) => setName(event.target.value)}
      />
      <Button className="self-start" onClick={() => void save()} disabled={busy}>
        {busy ? words.saving : words.save}
      </Button>
      <Said text={said} />
    </div>
  );
}

export function ColleagueForm({
  colleague,
  areas,
  words,
  errors,
}: {
  colleague: (Omit<ColleagueInput, "aware"> & { id: string }) | null;
  areas: { key: string; name: string }[];
  words: Words;
  errors: Words;
}) {
  const router = useRouter();
  const blank: ColleagueInput = {
    id: null,
    name: "",
    oabUf: "",
    oabNumber: "",
    city: "",
    phone: "",
    email: "",
    areas: [],
    aware: false,
  };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<ColleagueInput>(colleague ? { ...colleague, aware: false } : blank);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const set = (patch: Partial<ColleagueInput>) => setForm((was) => ({ ...was, ...patch }));
  const save = async () => {
    setBusy(true);
    setSaid(null);
    const done = await saveColleagueAction(form).catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setSaid(done && !done.ok ? (errors[done.code] ?? words.failed!) : words.failed!);
    setOpen(false);
    if (!colleague) setForm(blank);
    start(() => router.refresh());
  };
  if (open === false) {
    return (
      <Button size="sm" variant={colleague ? "text" : "outline"} className="self-start" onClick={() => setOpen(true)}>
        {colleague ? words.edit : words.add}
      </Button>
    );
  }
  return (
    <div className="border-grey-100 flex w-full flex-col gap-3 rounded-xl border p-4">
      <Field
        name="colega"
        label={words.name!}
        value={form.name}
        maxLength={120}
        onChange={(e) => set({ name: e.target.value })}
      />
      <div className="grid gap-3 sm:grid-cols-[6rem_1fr_1fr]">
        <Field
          name="oab_uf"
          label={words.oab_uf!}
          value={form.oabUf}
          maxLength={2}
          onChange={(e) => set({ oabUf: e.target.value.toUpperCase() })}
        />
        <Field
          name="oab_numero"
          label={words.oab_number!}
          value={form.oabNumber}
          maxLength={8}
          onChange={(e) => set({ oabNumber: e.target.value.toUpperCase() })}
        />
        <Field
          name="cidade"
          label={words.city!}
          value={form.city}
          maxLength={80}
          onChange={(e) => set({ city: e.target.value })}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          name="telefone"
          type="tel"
          inputMode="tel"
          label={words.phone!}
          value={form.phone}
          maxLength={20}
          onChange={(e) => set({ phone: e.target.value })}
        />
        <Field
          name="email"
          type="email"
          label={words.email!}
          value={form.email}
          maxLength={254}
          onChange={(e) => set({ email: e.target.value })}
        />
      </div>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="text-text-primary mb-2 text-sm font-semibold">{words.areas}</legend>
        <div className="flex flex-wrap gap-2">
          {areas.map((area) => (
            <ToggleChip
              key={area.key}
              name={`area-${area.key}`}
              checked={form.areas.includes(area.key)}
              onChange={(e) =>
                set({
                  areas: e.target.checked ? [...form.areas, area.key] : form.areas.filter((key) => key !== area.key),
                })
              }
            >
              {area.name}
            </ToggleChip>
          ))}
        </div>
      </fieldset>
      <label className="text-text-primary flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={form.aware}
          onChange={(e) => set({ aware: e.target.checked })}
          className="mt-1"
        />
        <span>{words.aware}</span>
      </label>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => void save()} disabled={busy}>
          {busy ? words.saving : words.save}
        </Button>
        <Button variant="text" onClick={() => setOpen(false)} disabled={busy}>
          {words.cancel}
        </Button>
      </div>
      <Said text={said} />
    </div>
  );
}
