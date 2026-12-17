"use client";

// The acts of the Atendente page (parity AT-025, AT-028): the attendant's name saved with how it will present itself
// said beside it, and a colleague added or changed with the areas OneJur refers them in, in the kit's side panel. What
// is typed stays when the database refuses; the outcome is said where the person acted.
import { UFS, onlyDigits } from "@onejur/fields";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Drawer } from "../../../../../ui/drawer.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { PhoneField } from "../../../../../ui/phone-field.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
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

/**
 * "Cadastrar um colega" and "Mudar" (atendimento-24, 37): the colleague in the kit's side panel, which asks before
 * closing on what was typed; the phone masked and kept in digits, the bar's state chosen among the 27. Saved, the page
 * says so above the list (atendimento-25).
 */
export function ColleagueForm({
  colleague,
  areas,
  words,
  errors,
  closeIcon,
}: {
  colleague: (Omit<ColleagueInput, "aware"> & { id: string }) | null;
  areas: { key: string; name: string }[];
  words: Words;
  errors: Words;
  /** The panel's "x", drawn on the server. */
  closeIcon: ReactNode;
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
  const [form, setForm] = useState<ColleagueInput>(
    colleague ? { ...colleague, phone: onlyDigits(colleague.phone), aware: false } : blank,
  );
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const set = (patch: Partial<ColleagueInput>) => setForm((was) => ({ ...was, ...patch }));
  const save = async () => {
    setBusy(true);
    setSaid(null);
    const done = await saveColleagueAction({ ...form, phone: onlyDigits(form.phone) }).catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setSaid(done && !done.ok ? (errors[done.code] ?? words.failed!) : words.failed!);
    setOpen(false);
    if (!colleague) setForm(blank);
    start(() =>
      router.push(`/atendimento/atendente?aba=areas&feito=${colleague ? "colega_salvo" : "colega_novo"}`, {
        scroll: false,
      }),
    );
  };
  return (
    <>
      <Button
        size={colleague ? "sm" : "md"}
        variant={colleague ? "text" : "outline"}
        className="self-start"
        onClick={() => setOpen(true)}
      >
        {colleague ? words.edit : words.add}
      </Button>
      {open ? (
        <Drawer
          title={colleague ? words.edit_title! : words.add!}
          closeLabel={words.close!}
          closeIcon={closeIcon}
          onClose={() => setOpen(false)}
          footer={
            <span className="flex flex-wrap items-center gap-3">
              <Button onClick={() => void save()} disabled={busy}>
                {busy ? words.saving : words.save}
              </Button>
              {said ? (
                <span role="alert" className="text-text-primary text-sm">
                  {said}
                </span>
              ) : null}
            </span>
          }
        >
          <Field
            name="colega"
            label={words.name!}
            value={form.name}
            maxLength={120}
            onChange={(e) => set({ name: e.target.value })}
          />
          <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-3">
            <SelectField
              name="oab_uf"
              label={words.oab_uf!}
              value={form.oabUf}
              placeholder={words.oab_uf_choose}
              options={UFS.map((uf) => ({ value: uf, label: uf }))}
              onChange={(e) => set({ oabUf: e.target.value })}
            />
            <Field
              name="oab_numero"
              label={words.oab_number!}
              value={form.oabNumber}
              maxLength={8}
              inputMode="numeric"
              onChange={(e) => set({ oabNumber: e.target.value.toUpperCase() })}
            />
          </div>
          <Field
            name="cidade"
            label={words.city!}
            value={form.city}
            maxLength={80}
            onChange={(e) => set({ city: e.target.value })}
          />
          <PhoneField
            name="telefone"
            label={words.phone!}
            value={form.phone}
            onChange={(digits) => set({ phone: digits })}
          />
          <Field
            name="email"
            type="email"
            label={words.email!}
            value={form.email}
            maxLength={254}
            onChange={(e) => set({ email: e.target.value })}
          />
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
                      areas: e.target.checked
                        ? [...form.areas, area.key]
                        : form.areas.filter((key) => key !== area.key),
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
        </Drawer>
      ) : null}
    </>
  );
}
