"use client";

// The step "Perfil" (parity ID-035): the profile OneJur wrote for the firm, its facts written over in place. How the
// firm treats its clients, its tone and the length of its messages are chosen; how it presents itself, its words out
// of hours, what OneJur avoids saying and what each area accepts and declines are texts the step checks as the person
// types, naming in the field the mark or the promise that cannot go to a client (@onejur/rules/reply and
// @onejur/rules/promessa, the database saying it again). The messages OneJur wrote with the profile are an example,
// folded, and say so when the person changed the choices they were written with. What is typed lives with the flow.
import type { FirmProfile, ProfileExample } from "@onejur/rules/personality";
import { promiseIn } from "@onejur/rules/promessa";
import { markIn } from "@onejur/rules/reply";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import type { SetupWord } from "./setup-words.ts";

type Say = (key: SetupWord, values?: Readonly<Record<string, string | number>>) => string;

/** What the step lets the person write over, as the fields hold it: what OneJur avoids is one text a line. */
export interface ProfileDraft {
  tratamento: FirmProfile["tratamento"];
  tom: FirmProfile["tom"];
  tamanho: FirmProfile["tamanho"];
  sobre: string;
  fora: string;
  evitar: string;
  areas: { aceita: string; nao_aceita: string }[];
}

const SOBRE_MOST = 300;
const FORA_MOST = 300;
const AREA_MOST = 300;
const AVOID_MOST = 200;
const AVOID_COUNT = 10;

export function draftOf(profile: FirmProfile): ProfileDraft {
  return {
    tratamento: profile.tratamento,
    tom: profile.tom,
    tamanho: profile.tamanho,
    sobre: profile.apresentacao.sobre,
    fora: profile.fora_do_horario,
    evitar: profile.evitar.join("\n"),
    areas: profile.areas.map((area) => ({ aceita: area.aceita, nao_aceita: area.nao_aceita })),
  };
}

const lines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim().replace(/\s+/g, " ").slice(0, AVOID_MOST))
    .filter(Boolean);

const one = (text: string) => text.trim().replace(/\s+/g, " ");

/** The profile as the person left it: the base's, with what the step lets them write over. */
export function profileFrom(base: FirmProfile, draft: ProfileDraft): FirmProfile {
  return {
    ...base,
    apresentacao: { ...base.apresentacao, sobre: one(draft.sobre) },
    tratamento: draft.tratamento,
    tom: draft.tom,
    tamanho: draft.tamanho,
    fora_do_horario: one(draft.fora),
    evitar: lines(draft.evitar).slice(0, AVOID_COUNT),
    areas: base.areas.map((area, index) => ({
      ...area,
      aceita: one(draft.areas[index]?.aceita ?? area.aceita),
      nao_aceita: one(draft.areas[index]?.nao_aceita ?? area.nao_aceita),
    })),
  };
}

/** Whether the person changed anything of the base. */
export function profileChanged(base: FirmProfile, draft: ProfileDraft): boolean {
  return JSON.stringify(profileFrom(base, draft)) !== JSON.stringify(profileFrom(base, draftOf(base)));
}

/**
 * What each field says before it sends, by its place ("sobre", "fora", "evitar", "aceita.0", "nao_aceita.0"): the
 * mark the rules of writing refuse, or the words that promise a result, a value or a time. What OneJur avoids may name
 * the promises it forbids, so it is held only to the marks.
 */
export function profileProblems(draft: ProfileDraft, w: Say): Record<string, string> {
  const found: Record<string, string> = {};
  const check = (place: string, text: string, promises: boolean) => {
    const mark = markIn(text);
    if (mark) {
      found[place] = w("setup.profile_mark");
      return;
    }
    const words = promises ? promiseIn(text) : null;
    if (words) found[place] = w("setup.edit_promise", { words });
  };
  check("sobre", draft.sobre, true);
  check("fora", draft.fora, true);
  check("evitar", draft.evitar, false);
  draft.areas.forEach((area, index) => {
    check(`aceita.${index}`, area.aceita, true);
    check(`nao_aceita.${index}`, area.nao_aceita, true);
  });
  return found;
}

function Choice<T extends string>({
  name,
  legend,
  options,
  value,
  label,
  onChange,
}: {
  name: string;
  legend: string;
  options: readonly T[];
  value: T;
  label: (option: T) => string;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-text-primary mb-1 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option}
            className="border-grey-200 bg-background-paper text-text-primary has-[:checked]:border-primary has-[:checked]:bg-primary-tint has-[:focus-visible]:outline-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold has-[:focus-visible]:outline-2"
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              className="accent-primary size-4"
            />
            {label(option)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ProfileEditor({
  base,
  draft,
  examples,
  problems,
  onChange,
  w,
}: {
  base: FirmProfile;
  draft: ProfileDraft;
  examples: ProfileExample[];
  problems: Record<string, string>;
  onChange: (draft: ProfileDraft) => void;
  w: Say;
}) {
  const set = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => onChange({ ...draft, [key]: value });
  const setArea = (index: number, key: "aceita" | "nao_aceita", value: string) =>
    onChange({
      ...draft,
      areas: draft.areas.map((area, at) => (at === index ? { ...area, [key]: value } : area)),
    });
  const before = draft.tratamento !== base.tratamento || draft.tom !== base.tom || draft.tamanho !== base.tamanho;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Choice
          name="profile-treatment"
          legend={w("setup.profile_treatment")}
          options={["voce", "senhor"] as const}
          value={draft.tratamento}
          label={(option) => w(`setup.profile_treatment.${option}`)}
          onChange={(value) => set("tratamento", value)}
        />
        <Choice
          name="profile-tone"
          legend={w("setup.profile_tone")}
          options={["proximo", "formal"] as const}
          value={draft.tom}
          label={(option) => w(`setup.profile_tone.${option}`)}
          onChange={(value) => set("tom", value)}
        />
        <Choice
          name="profile-length"
          legend={w("setup.profile_length")}
          options={["curtas", "explicadas"] as const}
          value={draft.tamanho}
          label={(option) => w(`setup.profile_length.${option}`)}
          onChange={(value) => set("tamanho", value)}
        />
      </div>
      <TextAreaField
        name="profile-about"
        label={w("setup.profile_about")}
        maxLength={SOBRE_MOST}
        rows={3}
        value={draft.sobre}
        onChange={(event) => set("sobre", event.target.value)}
        error={problems.sobre ?? null}
      />
      <TextAreaField
        name="profile-out-of-hours"
        label={w("setup.profile_out_of_hours")}
        maxLength={FORA_MOST}
        rows={2}
        value={draft.fora}
        onChange={(event) => set("fora", event.target.value)}
        error={problems.fora ?? null}
      />
      <TextAreaField
        name="profile-avoid"
        label={w("setup.profile_avoid")}
        hint={w("setup.profile_avoid_hint")}
        maxLength={AVOID_COUNT * (AVOID_MOST + 1)}
        rows={3}
        value={draft.evitar}
        onChange={(event) => set("evitar", event.target.value)}
        error={problems.evitar ?? null}
      />
      {base.areas.length > 0 ? (
        <div className="flex flex-col gap-4">
          {base.areas.map((area, index) => (
            <fieldset key={index} className="flex flex-col gap-3">
              <legend className="text-text-primary mb-1 text-base font-bold">{area.area}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextAreaField
                  name={`profile-accepts-${index}`}
                  label={w("setup.profile_accepts_field")}
                  maxLength={AREA_MOST}
                  rows={3}
                  value={draft.areas[index]?.aceita ?? ""}
                  onChange={(event) => setArea(index, "aceita", event.target.value)}
                  error={problems[`aceita.${index}`] ?? null}
                />
                <TextAreaField
                  name={`profile-declines-${index}`}
                  label={w("setup.profile_declines_field")}
                  maxLength={AREA_MOST}
                  rows={3}
                  value={draft.areas[index]?.nao_aceita ?? ""}
                  onChange={(event) => setArea(index, "nao_aceita", event.target.value)}
                  error={problems[`nao_aceita.${index}`] ?? null}
                />
              </div>
            </fieldset>
          ))}
        </div>
      ) : null}
      {examples.length > 0 ? (
        <details className="group flex flex-col gap-3">
          <summary className="text-primary cursor-pointer text-sm font-semibold">{w("setup.profile_examples")}</summary>
          <div className="mt-3 flex flex-col gap-4">
            {before ? <p className="text-text-muted text-sm">{w("setup.profile_examples_before")}</p> : null}
            <ol className="flex flex-col gap-4">
              {examples.map((example, index) => (
                <li key={index} className="flex flex-col gap-1.5">
                  <span className="text-text-muted text-sm">{example.situacao}</span>
                  <p className="bg-primary-tint text-text-primary max-w-xl self-start rounded-lg rounded-tl-sm px-4 py-3 text-sm whitespace-pre-line">
                    {example.mensagem}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </details>
      ) : null}
    </>
  );
}
