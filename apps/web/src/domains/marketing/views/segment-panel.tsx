"use client";

// A segment made or changed (parity MK-029), for who makes segments, opened by the address (?segmento=novo or its id):
// its name and its filters, the area first; each filter offers what the firm's people have (the kinds of the area's
// script, the cities, states and professions of the people a segment may take, each with how many), so nothing is
// typed that the rule would not find. How many people the filters hold is counted again by the database a moment after
// each change, a newer answer always winning. Nothing typed is lost: closing with a change unsaved asks first, and the
// main button saves and closes.
import { XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { SelectField } from "../../../ui/select-field.tsx";
import { ToggleChip } from "../../../ui/toggle-chip.tsx";
import {
  cleanFilters,
  filtersForArea,
  filtersProblem,
  originsFor,
  SEGMENT_LIMITS,
  SEGMENT_OUTCOMES,
  type SegmentArea,
  type SegmentFilters,
} from "./segments.ts";
import type { SegmentOption } from "./types.ts";

export interface SegmentSave {
  segment: string | null;
  name: string;
  filters: SegmentFilters;
}

type Count = { state: "idle" } | { state: "counting" } | { state: "counted"; count: number } | { state: "failed" };

/** How many options of a long list show at once; the search finds the others. */
const SHOWN = 24;

/** A list of the firm's cities or professions to pick from, with a search when it is long. */
function OptionsPick({
  name,
  legend,
  search,
  options,
  chosen,
  toggle,
  w,
}: {
  name: string;
  legend: string;
  search: string | null;
  options: readonly SegmentOption[];
  chosen: readonly string[];
  toggle: (value: string) => void;
  w: (key: string, values?: Record<string, string | number>) => string;
}) {
  const [query, setQuery] = useState("");
  const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/gu, "").toLowerCase().trim();
  const wanted = plain(query);
  const known = new Set(options.map((option) => option.value));
  const found = options.filter((option) => !wanted || plain(option.value).includes(wanted));
  const shown = [
    // What was chosen stays in sight, also when the people who had it are gone.
    ...chosen.filter((value) => !known.has(value)).map((value) => ({ value, count: 0 })),
    ...found.slice(0, SHOWN),
    ...found.slice(SHOWN).filter((option) => chosen.includes(option.value)),
  ];
  const hidden = found.length - shown.filter((option) => known.has(option.value)).length;
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="text-text-primary mb-1 text-sm font-bold">{legend}</legend>
      {options.length === 0 && chosen.length === 0 ? (
        <p className="text-text-muted m-0 text-sm">{w("segp.options_none")}</p>
      ) : (
        <>
          {search && options.length > SHOWN ? (
            <Field
              name={`procurar-${name}`}
              label={search}
              type="search"
              autoComplete="off"
              maxLength={60}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          ) : null}
          <div className="flex flex-wrap gap-2">
            {shown.map((option) => (
              <ToggleChip
                key={option.value}
                name={name}
                checked={chosen.includes(option.value)}
                onChange={() => toggle(option.value)}
              >
                {option.count > 0 ? w("segp.option", { value: option.value, count: option.count }) : option.value}
              </ToggleChip>
            ))}
          </div>
          {hidden > 0 ? (
            <p className="text-text-muted m-0 text-xs">{w("segp.options_more", { count: hidden })}</p>
          ) : null}
        </>
      )}
    </fieldset>
  );
}

export function SegmentPanel({
  segment,
  areas,
  options,
  countUrl,
  closeHref,
  save,
  words,
}: {
  segment: { id: string | null; name: string; filters: SegmentFilters };
  areas: readonly SegmentArea[];
  options: { cities: SegmentOption[]; ufs: SegmentOption[]; professions: SegmentOption[] };
  /** Where the database counts the filters (a POST of the filters, never in the address). */
  countUrl: string;
  closeHref: string;
  save: (input: SegmentSave) => Promise<{ code: string | null }>;
  words: Record<string, string>;
}) {
  const router = useRouter();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");
  const first = cleanFilters(segment.filters);
  const [name, setName] = useState(segment.name);
  const [filters, setFilters] = useState<SegmentFilters>(first);
  const [ageMin, setAgeMin] = useState(first.age_min ? String(first.age_min) : "");
  const [ageMax, setAgeMax] = useState(first.age_max ? String(first.age_max) : "");
  const [tried, setTried] = useState(false);
  // What a press answered, with what was typed then: once the person changes it, the answer no longer stands.
  const [answer, setAnswer] = useState<{ text: string; for: string } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [count, setCount] = useState<Count>({ state: "idle" });
  const [pending, start] = useTransition();
  const turn = useRef(0);

  const area = areas.find((one) => one.id === filters.area) ?? null;
  const ageOf = (typed: string) => (typed.trim() === "" ? null : Number(typed.trim()));
  const now: SegmentFilters = cleanFilters({ ...filters, age_min: ageOf(ageMin), age_max: ageOf(ageMax) });
  const nameNow = name.trim().replace(/\s+/gu, " ");
  const dirty = nameNow !== segment.name || JSON.stringify(now) !== JSON.stringify(first);
  const problem = filtersProblem(now);
  const nameWrong = nameNow.length < SEGMENT_LIMITS.name.min || nameNow.length > SEGMENT_LIMITS.name.max;

  // The count follows the filters, a moment after the last change; an older answer never covers a newer one.
  const shape = JSON.stringify(now);
  const typed = `${nameNow}|${shape}`;
  const said = answer && answer.for === typed ? answer.text : null;
  const setSaid = (text: string | null) => setAnswer(text === null ? null : { text, for: typed });
  useEffect(() => {
    if (problem) return;
    const mine = ++turn.current;
    const timer = window.setTimeout(() => {
      setCount({ state: "counting" });
      fetch(countUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ filters: JSON.parse(shape) as unknown }),
      })
        .then(async (response) => {
          const body = (await response.json().catch(() => null)) as { count?: unknown } | null;
          if (mine !== turn.current) return;
          setCount(
            response.ok && typeof body?.count === "number"
              ? { state: "counted", count: body.count }
              : { state: "failed" },
          );
        })
        .catch(() => {
          if (mine === turn.current) setCount({ state: "failed" });
        });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [shape, problem, countUrl]);

  const close = () => {
    if (dirty && !leaving) {
      setLeaving(true);
      return;
    }
    router.push(closeHref, { scroll: false });
  };

  const submit = () => {
    setTried(true);
    setSaid(null);
    if (nameWrong) {
      setSaid(w("error.name_invalid"));
      return;
    }
    if (problem) {
      setSaid(w(`error.${problem}`));
      return;
    }
    start(async () => {
      const result = await save({ segment: segment.id, name: nameNow, filters: now }).catch(() => ({
        code: "failed",
      }));
      if (result.code) {
        setSaid(words[`error.${result.code}`] ?? w("error.failed"));
        return;
      }
      setLeaving(true);
      router.push(closeHref, { scroll: false });
      router.refresh();
    });
  };

  const toggle = (key: "case_types" | "origins" | "outcomes" | "cities" | "ufs" | "professions", value: string) =>
    setFilters((was) => {
      const list = (was[key] ?? []) as string[];
      return { ...was, [key]: list.includes(value) ? list.filter((one) => one !== value) : [...list, value] };
    });

  const countLine =
    problem !== null
      ? null
      : count.state === "counting"
        ? w("segp.counting")
        : count.state === "counted"
          ? count.count === 0
            ? w("segp.count_none")
            : count.count === 1
              ? w("segp.count_one")
              : w("segp.count", { count: count.count.toLocaleString("pt-BR") })
          : count.state === "failed"
            ? w("segp.count_failed")
            : null;

  const ownAreas = areas.filter((one) => one.own);
  const moduleAreas = areas.filter((one) => !one.own);
  const areaOptions = [
    { value: "", label: w("segp.area_all") },
    ...ownAreas.map((one) => ({ value: one.id, label: one.name })),
    ...moduleAreas.map((one) => ({ value: one.id, label: one.name })),
  ];
  const active = filters.active === true ? "yes" : filters.active === false ? "no" : "any";

  return (
    <Drawer
      // Its own question before closing on what changed: the kit's is off here until the panel takes it.
      unsaved={false}
      title={segment.id ? w("segp.change_title") : w("segp.new_title")}
      closeLabel={w("segp.close")}
      closeIcon={<XIcon size={22} aria-hidden />}
      onClose={close}
      footer={
        leaving && dirty ? (
          <div className="flex flex-col gap-3" role="alert">
            <p className="text-text-primary text-sm font-semibold">{w("segp.unsaved")}</p>
            <span className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setLeaving(false)}>
                {w("segp.stay")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => router.push(closeHref, { scroll: false })}>
                {w("segp.leave")}
              </Button>
            </span>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {said ? (
              <p role="status" className="text-text-primary flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
                {said}
              </p>
            ) : null}
            <span className="flex flex-wrap items-center gap-2">
              <Button disabled={pending} onClick={submit}>
                {w("segp.save")}
              </Button>
              <Button variant="text" disabled={pending} onClick={close}>
                {w("segp.cancel")}
              </Button>
              <span role="status" aria-live="polite" className="text-text-primary ml-auto text-sm font-semibold">
                {countLine}
              </span>
            </span>
          </div>
        )
      }
    >
      <Field
        name="nome-do-segmento"
        label={w("segp.name")}
        autoComplete="off"
        maxLength={SEGMENT_LIMITS.name.max}
        value={name}
        error={tried && nameWrong ? w("error.name_invalid") : null}
        onChange={(event) => setName(event.target.value)}
      />
      <SelectField
        name="area-do-segmento"
        label={w("segp.area")}
        value={filters.area ?? ""}
        options={areaOptions}
        onChange={(event) =>
          setFilters((was) => filtersForArea(was, areas.find((one) => one.id === event.target.value) ?? null))
        }
      />
      {area?.own && area.types.length > 0 ? (
        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className="text-text-primary mb-1 text-sm font-bold">{w("segp.types")}</legend>
          <div className="flex flex-wrap gap-2">
            {area.types.map((type) => (
              <ToggleChip
                key={type.key}
                name="tipo-de-caso"
                checked={(filters.case_types ?? []).includes(type.key)}
                onChange={() => toggle("case_types", type.key)}
              >
                {type.name}
              </ToggleChip>
            ))}
          </div>
        </fieldset>
      ) : null}
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="text-text-primary mb-1 text-sm font-bold">{w("segp.origins")}</legend>
        <div className="flex flex-wrap gap-2">
          {originsFor(area).map((origin) => (
            <ToggleChip
              key={origin}
              name="origem"
              checked={(filters.origins ?? []).includes(origin)}
              onChange={() => toggle("origins", origin)}
            >
              {origin === "agency" ? w("segorigin.agency") : w(`origin.${origin}`)}
            </ToggleChip>
          ))}
        </div>
      </fieldset>
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="text-text-primary mb-1 text-sm font-bold">{w("segp.ages")}</legend>
        <span className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
          <Field
            name="idade-de"
            label={w("segp.age_min")}
            inputMode="numeric"
            autoComplete="off"
            maxLength={3}
            value={ageMin}
            error={tried && problem ? w("error.age_range") : null}
            onChange={(event) => setAgeMin(event.target.value.replace(/\D/gu, ""))}
          />
          <Field
            name="idade-ate"
            label={w("segp.age_max")}
            inputMode="numeric"
            autoComplete="off"
            maxLength={3}
            value={ageMax}
            onChange={(event) => setAgeMax(event.target.value.replace(/\D/gu, ""))}
          />
        </span>
      </fieldset>
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="text-text-primary mb-1 text-sm font-bold">{w("segp.outcomes")}</legend>
        <div className="flex flex-wrap gap-2">
          {SEGMENT_OUTCOMES.map((outcome) => (
            <ToggleChip
              key={outcome}
              name="resultado"
              checked={(filters.outcomes ?? []).includes(outcome)}
              onChange={() => toggle("outcomes", outcome)}
            >
              {w(`outcome.${outcome}`)}
            </ToggleChip>
          ))}
        </div>
      </fieldset>
      <SelectField
        name="caso-em-andamento"
        label={w("segp.active")}
        value={active}
        options={[
          { value: "any", label: w("segp.active_any") },
          { value: "yes", label: w("segp.active_yes") },
          { value: "no", label: w("segp.active_no") },
        ]}
        onChange={(event) =>
          setFilters((was) => ({
            ...was,
            active: event.target.value === "yes" ? true : event.target.value === "no" ? false : null,
          }))
        }
      />
      <OptionsPick
        name="cidade"
        legend={w("segp.cities")}
        search={w("segp.search_cities")}
        options={options.cities}
        chosen={filters.cities ?? []}
        toggle={(value) => toggle("cities", value)}
        w={w}
      />
      <OptionsPick
        name="estado"
        legend={w("segp.ufs")}
        search={null}
        options={options.ufs}
        chosen={filters.ufs ?? []}
        toggle={(value) => toggle("ufs", value)}
        w={w}
      />
      <OptionsPick
        name="profissao"
        legend={w("segp.professions")}
        search={w("segp.search_professions")}
        options={options.professions}
        chosen={filters.professions ?? []}
        toggle={(value) => toggle("professions", value)}
        w={w}
      />
      <p className="text-text-secondary-dark m-0 text-sm">{w("segp.always_out")}</p>
    </Drawer>
  );
}
