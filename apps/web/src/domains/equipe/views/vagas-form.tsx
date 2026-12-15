"use client";

// The vacancy's panel (parity TR-067; the canvas of 2026-12-03): its title, the bond the person would have, the books'
// cost centre, what the person does, its criteria and who interviews for it. Each criterion is checked by the rule
// vaga-v1 while it is typed (the same function the command runs when it saves and publishes), and one the selection
// may not ask is said beside it with the reason and the law. An open vacancy keeps its criteria. What was typed stays
// when the save is refused.
import { protectedCriterion } from "@onejur/rules/vaga";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { HIRING_LIMITS as L, type Bond } from "./vagas-tipos.ts";

export interface VacancyFormWords {
  title: string;
  titleHint: string;
  bond: string;
  bondNone: string;
  bonds: Record<Bond, string>;
  costCenter: string;
  costCenterNone: string;
  about: string;
  aboutHint: string;
  criteria: string;
  criteriaHint: string;
  /** "Critério {n}" */
  criterion: string;
  addCriterion: string;
  /** "Tirar o critério {n}" */
  removeCriterion: string;
  criteriaFixed: string;
  criteriaFull: string;
  interviewers: string;
  interviewersHint: string;
  save: string;
  saving: string;
  /** The reason and the law of each factor the rule finds, by its key. */
  factors: Record<string, string>;
  failed: string;
  errors: Record<string, string>;
}

export interface VacancyFormInitial {
  id: string | null;
  status: "draft" | "open" | "closed";
  title: string;
  bond: Bond | null;
  cost_center_id: string | null;
  about: string;
  criteria: string[];
  interviewers: string[];
}

export type SaveVacancy = (input: {
  id: string | null;
  title: string;
  bond: Bond | null;
  cost_center_id: string | null;
  about: string;
  criteria: string[];
  interviewers: string[];
}) => Promise<{ code: string | null; id: string | null }>;

const BOND_ORDER: readonly Bond[] = ["empregado", "estagiario", "associado", "prestador", "socio"];

export function VacancyForm({
  initial,
  people,
  costCenters,
  save,
  words,
}: {
  initial: VacancyFormInitial;
  people: readonly { id: string; name: string }[];
  costCenters: readonly { id: string; name: string }[];
  save: SaveVacancy;
  words: VacancyFormWords;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [bond, setBond] = useState<string>(initial.bond ?? "");
  const [center, setCenter] = useState<string>(initial.cost_center_id ?? "");
  const [about, setAbout] = useState(initial.about);
  const [criteria, setCriteria] = useState<string[]>(initial.criteria.length > 0 ? initial.criteria : [""]);
  const [chosen, setChosen] = useState<Set<string>>(new Set(initial.interviewers));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fixed = initial.status === "open";

  const setCriterion = (index: number, value: string) =>
    setCriteria((list) => list.map((item, at) => (at === index ? value : item)));

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const typed = criteria.map((c) => c.replace(/\s+/gu, " ").trim()).filter((c) => c !== "");
        start(async () => {
          const result = await save({
            id: initial.id,
            title,
            bond: (bond || null) as Bond | null,
            cost_center_id: center || null,
            about,
            criteria: typed,
            interviewers: [...chosen],
          });
          if (result.code) {
            setError(words.errors[result.code] ?? words.failed);
            return;
          }
          setError(null);
          router.replace(`/equipe/vagas?vaga=${result.id ?? initial.id ?? ""}`);
          router.refresh();
        });
      }}
    >
      <Field
        name="title"
        label={words.title}
        hint={words.titleHint}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        required
        minLength={L.title.min}
        maxLength={L.title.max}
        autoComplete="off"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="bond"
          label={words.bond}
          value={bond}
          onChange={(event) => setBond(event.target.value)}
          options={[
            { value: "", label: words.bondNone },
            ...BOND_ORDER.map((b) => ({ value: b, label: words.bonds[b] })),
          ]}
        />
        {costCenters.length > 0 ? (
          <SelectField
            name="cost_center_id"
            label={words.costCenter}
            value={center}
            onChange={(event) => setCenter(event.target.value)}
            options={[
              { value: "", label: words.costCenterNone },
              ...costCenters.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
        ) : null}
      </div>
      <TextAreaField
        name="about"
        label={words.about}
        hint={words.aboutHint}
        value={about}
        onChange={(event) => setAbout(event.target.value)}
        maxLength={L.about.max}
        rows={4}
      />
      <fieldset className="flex flex-col gap-3">
        <legend className="text-text-primary mb-1 text-sm font-semibold">{words.criteria}</legend>
        <p className="text-text-muted m-0 text-xs">{fixed ? words.criteriaFixed : words.criteriaHint}</p>
        {fixed ? (
          <ol className="m-0 flex list-decimal flex-col gap-1 pl-5">
            {initial.criteria.map((c, index) => (
              <li key={index} className="text-text-primary text-sm">
                {c}
              </li>
            ))}
          </ol>
        ) : (
          <>
            {criteria.map((value, index) => {
              const found = protectedCriterion(value);
              const n = index + 1;
              return (
                <div key={index} className="flex items-start gap-2">
                  <Field
                    name="criterion"
                    className="min-w-0 flex-1"
                    label={fillTemplate(words.criterion, { n })}
                    value={value}
                    onChange={(event) => setCriterion(index, event.target.value)}
                    maxLength={L.criterion.max}
                    autoComplete="off"
                    error={found ? (words.factors[found.factor] ?? words.failed) : null}
                  />
                  {criteria.length > 1 ? (
                    <Button
                      variant="text"
                      size="sm"
                      className="mt-7"
                      aria-label={fillTemplate(words.removeCriterion, { n })}
                      onClick={() => setCriteria((list) => list.filter((_, at) => at !== index))}
                    >
                      ×
                    </Button>
                  ) : null}
                </div>
              );
            })}
            {criteria.length < L.criteria.max ? (
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                onClick={() => setCriteria((list) => [...list, ""])}
              >
                {words.addCriterion}
              </Button>
            ) : (
              <p className="text-text-muted m-0 text-xs">{words.criteriaFull}</p>
            )}
          </>
        )}
      </fieldset>
      {people.length > 0 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-text-primary mb-1 text-sm font-semibold">{words.interviewers}</legend>
          <p className="text-text-muted m-0 text-xs">{words.interviewersHint}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {people.map((person) => (
              <label key={person.id} className="text-text-primary flex min-h-10 items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  name="interviewer"
                  value={person.id}
                  className="size-4"
                  checked={chosen.has(person.id)}
                  onChange={(event) =>
                    setChosen((now) => {
                      const next = new Set(now);
                      if (event.target.checked) next.add(person.id);
                      else next.delete(person.id);
                      return next;
                    })
                  }
                />
                {person.name}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? words.saving : words.save}
      </Button>
    </form>
  );
}
