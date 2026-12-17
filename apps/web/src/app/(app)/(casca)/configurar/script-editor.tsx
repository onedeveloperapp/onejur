"use client";

// The person's adjustment of an area's draft script (parity ID-036, ID-A09; ONE's area-script-editor), in a panel over
// the right side: every part of what OneJur wrote, each list with "Incluir" at its foot and the bin at each line.
// Saved whole, within the shape and the rules for everybody, which the database checks again. OneJur checks each text
// as it is typed: one that promises a result, a value or a time is said beside its own field with the words that do
// (@onejur/rules/promessa, the database's private.promise_in over the same cases), and a text left blank is said
// beside it, both before anything is sent, their parts opened; closing with changes asks first, so nothing typed is
// lost in silence. It loads when it is first opened.
import {
  newScriptKey,
  scriptHoles,
  scriptOf,
  SCRIPT_DOCUMENT_KINDS,
  SCRIPT_LIMITS,
  SCRIPT_PHASES,
  SCRIPT_WORKERS,
  SENSITIVE_DATA,
  type AreaScript,
} from "@onejur/rules/area-script";
import { CRITERIA } from "@onejur/rules/area-triage";
import { promisesIn } from "@onejur/rules/promessa";
import { CaretDownIcon, PlusIcon, TrashIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "../../../../ui/button.tsx";
import { Drawer } from "../../../../ui/drawer.tsx";
import { Field } from "../../../../ui/field.tsx";
import { IconButton } from "../../../../ui/icon-button.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { Switch } from "../../../../ui/switch.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import { ToggleChip } from "../../../../ui/toggle-chip.tsx";
import { saveAreaScriptAction } from "./actions.ts";
import type { SetupWord } from "./setup-words.ts";

type Say = (key: SetupWord, values?: Readonly<Record<string, string | number>>) => string;
type Part = "tipos" | "perguntas" | "etapas" | "tarefas" | "palavras" | "tribunais" | "sensiveis";

/** What a refusal of the database is said with here, where the person can mend the text themselves. */
const ERROR_WORD: Record<string, SetupWord> = {
  script_shape: "setup.edit_error_shape",
  script_copy_rules: "setup.edit_error_copy_rules",
  script_promise: "setup.edit_error_promise",
};

/** The part of the panel a place of the script is in ("tipos.0.nome", "duvidas"). */
function partOf(place: string): Part {
  const head = place.split(".")[0] ?? "";
  return (["honorarios", "duvidas", "recusa"].includes(head) ? "palavras" : head) as Part;
}

/** One line of a list: its fields, and the bin. */
function Line({ remove, onRemove, children }: { remove: string; onRemove: (() => void) | null; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">{children}</div>
      {onRemove ? (
        <IconButton label={remove} onClick={onRemove} className="mt-[1.625rem]">
          <TrashIcon size={18} aria-hidden />
        </IconButton>
      ) : null}
    </div>
  );
}

function Add({ label, onAdd, full }: { label: string; onAdd: () => void; full: boolean }) {
  return (
    <Button variant="text" size="sm" className="self-start" onClick={onAdd} disabled={full}>
      <PlusIcon size={16} aria-hidden />
      {label}
    </Button>
  );
}

export default function ScriptEditor({
  areaName,
  version,
  initial,
  w,
  refusal,
  onClose,
  onSaved,
}: {
  areaName: string;
  version: string;
  initial: AreaScript;
  w: Say;
  /** The words of a refusal's code that has none of its own here. */
  refusal: (code: string) => string;
  onClose: () => void;
  onSaved: (script: AreaScript) => void;
}) {
  const [script, setScript] = useState<AreaScript>(initial);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [holes, setHoles] = useState<ReadonlySet<string>>(new Set());
  const [leaving, setLeaving] = useState(false);
  const [open, setOpen] = useState<ReadonlySet<Part>>(new Set<Part>(["tipos"]));

  const change = (update: (draft: AreaScript) => void) => {
    setDirty(true);
    setLeaving(false);
    setScript((current) => {
      const next = structuredClone(current);
      update(next);
      return next;
    });
  };
  // What promises, by the place of its field: the pieces of a kind are one field, so their place is the list's.
  const promises = useMemo(
    () =>
      new Map(
        promisesIn(script).map((found) => [found.place.replace(/^(tipos\.\d+\.pecas)\.\d+$/u, "$1"), found.words]),
      ),
    [script],
  );
  const promise = (place: string) => {
    const words = promises.get(place);
    return words ? w("setup.edit_promise", { words }) : null;
  };
  const hole = (place: string, word: SetupWord = "setup.edit_hole") => (holes.has(place) ? w(word) : promise(place));
  const close = () => (dirty && !leaving ? setLeaving(true) : onClose());

  async function save() {
    setError(null);
    setLeaving(false);
    const missing = scriptHoles(script);
    setHoles(new Set(missing));
    if (missing.length > 0 || promises.size > 0) {
      const parts = [...missing, ...promises.keys()].map(partOf);
      setOpen((current) => new Set([...current, ...parts]));
      setError(w(missing.length > 0 ? "setup.edit_holes" : "setup.edit_promises"));
      // The first blank is reached by itself, its part just opened.
      setTimeout(() => document.querySelector<HTMLElement>("dialog[open] [aria-invalid='true']")?.focus(), 0);
      return;
    }
    setBusy(true);
    const state = await saveAreaScriptAction({ version, script }).catch(() => ({ code: "failed", field: null }));
    setBusy(false);
    if (!state.code) return onSaved(scriptOf(script) ?? script);
    const word = ERROR_WORD[state.code];
    setError(word ? w(word) : refusal(state.code));
  }

  const part = (key: Part, title: SetupWord, count: number | null, children: ReactNode) => {
    const shown = open.has(key);
    return (
      <section className="border-grey-200 rounded-lg border">
        <h3>
          <button
            type="button"
            aria-expanded={shown}
            aria-controls={`roteiro-${key}`}
            onClick={() =>
              setOpen((current) => {
                const next = new Set(current);
                if (!next.delete(key)) next.add(key);
                return next;
              })
            }
            className="text-text-primary hover:bg-grey-25 flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-4 py-2 text-left font-bold"
          >
            <span>{w(title)}</span>
            <span className="text-text-muted flex items-center gap-2 text-sm font-semibold tabular-nums">
              {count}
              <CaretDownIcon
                size={18}
                aria-hidden
                className={shown ? "rotate-180 transition-transform" : "transition-transform"}
              />
            </span>
          </button>
        </h3>
        <div id={`roteiro-${key}`} hidden={!shown} className="border-grey-100 border-t px-4 py-4">
          <div className="flex flex-col gap-4">{children}</div>
        </div>
      </section>
    );
  };

  const remove = (name: string, fallback: SetupWord) => w("setup.edit_remove", { name: name.trim() || w(fallback) });
  const phases = SCRIPT_PHASES.map((phase) => ({ value: phase, label: w(`setup.script_phase.${phase}`) }));

  /** The kinds of case a question or a work is of: none marked is all of them. */
  const typesOf = (place: string, chosen: readonly string[], set: (keys: string[]) => void) =>
    script.tipos.length > 1 ? (
      <fieldset className="flex flex-col gap-2">
        <legend className="text-text-primary mb-1.5 text-sm font-semibold">{w("setup.edit_types_of")}</legend>
        <div className="flex flex-wrap gap-2">
          {script.tipos.map((type) => (
            <ToggleChip
              key={type.chave}
              name={`${place}-${type.chave}`}
              checked={chosen.includes(type.chave)}
              onChange={(event) =>
                set(event.target.checked ? [...chosen, type.chave] : chosen.filter((key) => key !== type.chave))
              }
            >
              {type.nome.trim() || w("setup.edit_unnamed_type")}
            </ToggleChip>
          ))}
        </div>
        <p className="text-text-muted text-xs">{w("setup.edit_types_of_hint")}</p>
      </fieldset>
    ) : null;

  const types = (
    <>
      {script.tipos.map((type, i) => (
        <div key={type.chave} className="bg-grey-25 flex flex-col gap-4 rounded-lg p-3">
          <div className="flex items-start gap-2">
            <Field
              name={`tipo-${type.chave}`}
              label={w("setup.edit_type")}
              value={type.nome}
              maxLength={80}
              error={hole(`tipos.${i}.nome`)}
              onChange={(event) => change((draft) => void (draft.tipos[i]!.nome = event.target.value))}
              className="min-w-0 flex-1"
            />
            {script.tipos.length > 1 ? (
              <IconButton
                label={remove(type.nome, "setup.edit_unnamed_type")}
                className="mt-[1.625rem]"
                onClick={() =>
                  change((draft) => {
                    draft.tipos.splice(i, 1);
                    for (const one of [...draft.perguntas, ...draft.tarefas])
                      one.tipos = one.tipos.filter((key) => key !== type.chave);
                  })
                }
              >
                <TrashIcon size={18} aria-hidden />
              </IconButton>
            ) : null}
          </div>
          {type.documentos.length > 0 ? (
            <div className="flex flex-col gap-4">
              {type.documentos.map((document, j) => (
                <div key={document.chave} className="border-grey-200 flex flex-col gap-2 border-l-2 pl-3">
                  <Line
                    remove={remove(document.nome, "setup.edit_document")}
                    onRemove={() => change((draft) => void draft.tipos[i]!.documentos.splice(j, 1))}
                  >
                    <Field
                      name={`doc-${type.chave}-${document.chave}`}
                      label={w("setup.edit_document")}
                      value={document.nome}
                      maxLength={120}
                      error={hole(`tipos.${i}.documentos.${j}.nome`)}
                      onChange={(event) =>
                        change((draft) => void (draft.tipos[i]!.documentos[j]!.nome = event.target.value))
                      }
                      className="sm:col-span-2"
                    />
                    <SelectField
                      name={`doc-tipo-${type.chave}-${document.chave}`}
                      label={w("setup.edit_document_kind")}
                      value={document.tipo}
                      options={SCRIPT_DOCUMENT_KINDS.map((kind) => ({
                        value: kind,
                        label: w(`setup.edit_kind.${kind}`),
                      }))}
                      onChange={(event) =>
                        change(
                          (draft) =>
                            void (draft.tipos[i]!.documentos[j]!.tipo = event.target
                              .value as (typeof SCRIPT_DOCUMENT_KINDS)[number]),
                        )
                      }
                    />
                    <SelectField
                      name={`doc-por-${type.chave}-${document.chave}`}
                      label={w("setup.edit_document_per")}
                      value={document.por}
                      options={(["caso", "pessoa"] as const).map((per) => ({
                        value: per,
                        label: w(`setup.edit_per.${per}`),
                      }))}
                      onChange={(event) =>
                        change(
                          (draft) =>
                            void (draft.tipos[i]!.documentos[j]!.por = event.target.value as "caso" | "pessoa"),
                        )
                      }
                    />
                  </Line>
                  <Switch
                    label={<span className="text-sm">{w("setup.edit_essential")}</span>}
                    checked={document.essencial}
                    onChange={(event) =>
                      change((draft) => void (draft.tipos[i]!.documentos[j]!.essencial = event.target.checked))
                    }
                  />
                </div>
              ))}
            </div>
          ) : null}
          <Add
            label={w("setup.edit_add_document")}
            full={type.documentos.length >= SCRIPT_LIMITS.documents}
            onAdd={() =>
              change((draft) => {
                const list = draft.tipos[i]!.documentos;
                const chave = newScriptKey(
                  "doc",
                  list.map((one) => one.chave),
                );
                list.push({ chave, nome: "", tipo: "other", por: "caso", essencial: true });
              })
            }
          />
          <TextAreaField
            name={`pecas-${type.chave}`}
            label={w("setup.script_pieces")}
            hint={w("setup.edit_pieces_hint")}
            rows={2}
            value={type.pecas.join("\n")}
            error={promise(`tipos.${i}.pecas`)}
            onChange={(event) => {
              const pieces =
                event.target.value === "" ? [] : event.target.value.split("\n").slice(0, SCRIPT_LIMITS.pieces);
              change((draft) => void (draft.tipos[i]!.pecas = pieces));
            }}
          />
        </div>
      ))}
      <Add
        label={w("setup.edit_add_type")}
        full={script.tipos.length >= SCRIPT_LIMITS.types}
        onAdd={() =>
          change((draft) => {
            const chave = newScriptKey(
              "tipo",
              draft.tipos.map((one) => one.chave),
            );
            draft.tipos.push({ chave, nome: "", documentos: [], pecas: [] });
          })
        }
      />
    </>
  );

  const questions = (
    <>
      {script.perguntas.map((question, i) => (
        <div key={question.chave} className="bg-grey-25 flex flex-col gap-4 rounded-lg p-3">
          <div className="flex items-start gap-2">
            <TextAreaField
              name={`pergunta-${question.chave}`}
              label={w("setup.edit_question", { number: i + 1 })}
              rows={2}
              value={question.texto}
              maxLength={300}
              error={hole(`perguntas.${i}.texto`)}
              onChange={(event) => change((draft) => void (draft.perguntas[i]!.texto = event.target.value))}
              className="min-w-0 flex-1"
            />
            <IconButton
              label={w("setup.edit_remove", { name: w("setup.edit_question", { number: i + 1 }) })}
              className="mt-[1.625rem]"
              onClick={() => change((draft) => void draft.perguntas.splice(i, 1))}
            >
              <TrashIcon size={18} aria-hidden />
            </IconButton>
          </div>
          {typesOf(`pergunta-tipo-${question.chave}`, question.tipos, (keys) =>
            change((draft) => void (draft.perguntas[i]!.tipos = keys)),
          )}
          <div className="flex flex-col gap-3">
            {question.opcoes.map((option, j) => (
              <Line
                key={option.chave}
                remove={w("setup.edit_remove", { name: w("setup.edit_option", { number: j + 1 }) })}
                onRemove={
                  question.opcoes.length > 2
                    ? () => change((draft) => void draft.perguntas[i]!.opcoes.splice(j, 1))
                    : null
                }
              >
                <Field
                  name={`resposta-${question.chave}-${option.chave}`}
                  label={w("setup.edit_option", { number: j + 1 })}
                  value={option.texto}
                  maxLength={80}
                  error={hole(`perguntas.${i}.opcoes.${j}.texto`)}
                  onChange={(event) =>
                    change((draft) => void (draft.perguntas[i]!.opcoes[j]!.texto = event.target.value))
                  }
                />
                <SelectField
                  name={`criterio-${question.chave}-${option.chave}`}
                  label={w("setup.edit_criterion")}
                  value={option.criterio}
                  options={CRITERIA.map((criterion) => ({
                    value: criterion,
                    label: w(`setup.edit_criterion.${criterion}`),
                  }))}
                  onChange={(event) =>
                    change(
                      (draft) =>
                        void (draft.perguntas[i]!.opcoes[j]!.criterio = event.target
                          .value as (typeof CRITERIA)[number]),
                    )
                  }
                />
              </Line>
            ))}
            {hole(`perguntas.${i}.opcoes`) ? (
              <Notice tone="error">{hole(`perguntas.${i}.opcoes`, "setup.edit_hole_options")}</Notice>
            ) : null}
            <Add
              label={w("setup.edit_add_option")}
              full={question.opcoes.length >= SCRIPT_LIMITS.options}
              onAdd={() =>
                change((draft) => {
                  const list = draft.perguntas[i]!.opcoes;
                  list.push({
                    chave: newScriptKey(
                      "resposta",
                      list.map((one) => one.chave),
                    ),
                    texto: "",
                    criterio: "pessoa",
                  });
                })
              }
            />
          </div>
        </div>
      ))}
      <Add
        label={w("setup.edit_add_question")}
        full={script.perguntas.length >= SCRIPT_LIMITS.questions}
        onAdd={() =>
          change((draft) => {
            const chave = newScriptKey(
              "pergunta",
              draft.perguntas.map((one) => one.chave),
            );
            draft.perguntas.push({
              chave,
              texto: "",
              tipos: [],
              opcoes: [
                { chave: "resposta_1", texto: "", criterio: "segue" },
                { chave: "resposta_2", texto: "", criterio: "nao_atendemos" },
              ],
            });
          })
        }
      />
    </>
  );

  const stages = (
    <>
      {script.etapas.map((stage, i) => (
        <Line
          key={stage.chave}
          remove={remove(stage.nome, "setup.edit_stage")}
          onRemove={() => change((draft) => void draft.etapas.splice(i, 1))}
        >
          <Field
            name={`etapa-${stage.chave}`}
            label={w("setup.edit_stage")}
            value={stage.nome}
            maxLength={80}
            error={hole(`etapas.${i}.nome`)}
            onChange={(event) => change((draft) => void (draft.etapas[i]!.nome = event.target.value))}
          />
          <SelectField
            name={`etapa-fase-${stage.chave}`}
            label={w("setup.edit_phase")}
            value={stage.fase}
            options={phases}
            onChange={(event) =>
              change((draft) => void (draft.etapas[i]!.fase = event.target.value as (typeof SCRIPT_PHASES)[number]))
            }
          />
        </Line>
      ))}
      <Add
        label={w("setup.edit_add_stage")}
        full={script.etapas.length >= SCRIPT_LIMITS.stages}
        onAdd={() =>
          change((draft) => {
            const chave = newScriptKey(
              "etapa",
              draft.etapas.map((one) => one.chave),
            );
            draft.etapas.push({ chave, nome: "", fase: "processo" });
          })
        }
      />
    </>
  );

  const works = (
    <>
      {script.tarefas.map((work, i) => (
        <div key={work.chave} className="border-grey-200 flex flex-col gap-3 border-l-2 pl-3">
          <Line
            remove={remove(work.nome, "setup.edit_work")}
            onRemove={() => change((draft) => void draft.tarefas.splice(i, 1))}
          >
            <Field
              name={`trabalho-${work.chave}`}
              label={w("setup.edit_work")}
              value={work.nome}
              maxLength={120}
              error={hole(`tarefas.${i}.nome`)}
              onChange={(event) => change((draft) => void (draft.tarefas[i]!.nome = event.target.value))}
              className="sm:col-span-2"
            />
            <SelectField
              name={`trabalho-quem-${work.chave}`}
              label={w("setup.edit_worker")}
              value={work.quem}
              options={SCRIPT_WORKERS.map((who) => ({ value: who, label: w(`setup.edit_worker.${who}`) }))}
              onChange={(event) =>
                change((draft) => void (draft.tarefas[i]!.quem = event.target.value as (typeof SCRIPT_WORKERS)[number]))
              }
            />
            <SelectField
              name={`trabalho-fase-${work.chave}`}
              label={w("setup.edit_phase")}
              value={work.fase}
              options={phases}
              onChange={(event) =>
                change((draft) => void (draft.tarefas[i]!.fase = event.target.value as (typeof SCRIPT_PHASES)[number]))
              }
            />
          </Line>
          {typesOf(`trabalho-tipo-${work.chave}`, work.tipos, (keys) =>
            change((draft) => void (draft.tarefas[i]!.tipos = keys)),
          )}
        </div>
      ))}
      <Add
        label={w("setup.edit_add_work")}
        full={script.tarefas.length >= SCRIPT_LIMITS.works}
        onAdd={() =>
          change((draft) => {
            const chave = newScriptKey(
              "trabalho",
              draft.tarefas.map((one) => one.chave),
            );
            draft.tarefas.push({ chave, nome: "", quem: "escritorio", fase: "documentos", tipos: [] });
          })
        }
      />
    </>
  );

  const firmWords = (
    <>
      <TextAreaField
        name="honorarios"
        label={w("setup.script_fees")}
        hint={w("setup.edit_fees_hint")}
        value={script.honorarios}
        error={promise("honorarios")}
        maxLength={1500}
        rows={4}
        onChange={(event) => change((draft) => void (draft.honorarios = event.target.value))}
      />
      <TextAreaField
        name="duvidas"
        label={w("setup.script_doubts")}
        value={script.duvidas}
        error={promise("duvidas")}
        maxLength={3000}
        rows={6}
        onChange={(event) => change((draft) => void (draft.duvidas = event.target.value))}
      />
      <TextAreaField
        name="recusa"
        label={w("setup.script_refusal")}
        hint={w("setup.edit_refusal_hint")}
        value={script.recusa}
        error={promise("recusa")}
        maxLength={500}
        rows={3}
        onChange={(event) => change((draft) => void (draft.recusa = event.target.value))}
      />
    </>
  );

  const courts = (
    <>
      {script.tribunais.map((court, i) => (
        <Line
          key={i}
          remove={remove(court.tribunal, "setup.edit_court")}
          onRemove={() => change((draft) => void draft.tribunais.splice(i, 1))}
        >
          <Field
            name={`tribunal-${i}`}
            label={w("setup.edit_court")}
            value={court.tribunal}
            maxLength={40}
            error={hole(`tribunais.${i}.tribunal`)}
            onChange={(event) => change((draft) => void (draft.tribunais[i]!.tribunal = event.target.value))}
          />
          <Field
            name={`sistema-${i}`}
            label={w("setup.edit_system")}
            value={court.sistema}
            error={promise(`tribunais.${i}.sistema`)}
            maxLength={40}
            onChange={(event) => change((draft) => void (draft.tribunais[i]!.sistema = event.target.value))}
          />
        </Line>
      ))}
      <Add
        label={w("setup.edit_add_court")}
        full={script.tribunais.length >= SCRIPT_LIMITS.courts}
        onAdd={() => change((draft) => void draft.tribunais.push({ tribunal: "", sistema: "" }))}
      />
    </>
  );

  const sensitive = (
    <>
      {script.sensiveis.map((data, i) => (
        <Line
          key={i}
          remove={remove(data.nome, "setup.edit_sensitive")}
          onRemove={() => change((draft) => void draft.sensiveis.splice(i, 1))}
        >
          <Field
            name={`sensivel-${i}`}
            label={w("setup.edit_sensitive")}
            value={data.nome}
            maxLength={120}
            error={hole(`sensiveis.${i}.nome`)}
            onChange={(event) => change((draft) => void (draft.sensiveis[i]!.nome = event.target.value))}
            className="sm:col-span-2"
          />
          <SelectField
            name={`sensivel-tipo-${i}`}
            label={w("setup.edit_sensitive_kind")}
            value={data.dado}
            options={SENSITIVE_DATA.map((kind) => ({ value: kind, label: w(`setup.edit_data.${kind}`) }))}
            onChange={(event) =>
              change((draft) => void (draft.sensiveis[i]!.dado = event.target.value as (typeof SENSITIVE_DATA)[number]))
            }
          />
          <Field
            name={`sensivel-anos-${i}`}
            type="number"
            min={1}
            max={30}
            label={w("setup.edit_keep")}
            value={data.guarda_anos}
            onChange={(event) =>
              change((draft) => void (draft.sensiveis[i]!.guarda_anos = Number(event.target.value) || 1))
            }
          />
        </Line>
      ))}
      <Add
        label={w("setup.edit_add_sensitive")}
        full={script.sensiveis.length >= SCRIPT_LIMITS.sensitive}
        onAdd={() => change((draft) => void draft.sensiveis.push({ dado: "outro", nome: "", guarda_anos: 5 }))}
      />
    </>
  );

  // Out of the step's form: a panel's field is not an answer of the step, and its Enter sends nothing of it.
  return createPortal(
    <Drawer
      wide
      // The editor asks its own question before closing on what was changed (its changes are not all typed).
      unsaved={false}
      title={w("setup.edit_title", { area: areaName })}
      closeLabel={w("setup.edit_close")}
      closeIcon={<XIcon size={20} aria-hidden />}
      onClose={busy ? () => {} : close}
      footer={
        <>
          {error ? <Notice tone="error">{error}</Notice> : null}
          {leaving ? (
            <>
              <p role="alert" className="text-text-primary text-sm font-semibold">
                {w("setup.edit_leave")}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={onClose}>
                  {w("setup.edit_leave_yes")}
                </Button>
                <Button variant="text" onClick={() => setLeaving(false)}>
                  {w("setup.edit_leave_no")}
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void save()} disabled={busy || !dirty}>
                {busy ? w("setup.edit_saving") : w("setup.edit_save")}
              </Button>
              <Button variant="text" onClick={close} disabled={busy}>
                {w("setup.edit_close")}
              </Button>
            </div>
          )}
        </>
      }
    >
      <p className="text-text-secondary-dark text-sm">{w("setup.edit_lead")}</p>
      {part("tipos", "setup.script_types", script.tipos.length, types)}
      {part("perguntas", "setup.script_questions", script.perguntas.length, questions)}
      {part("etapas", "setup.script_stages", script.etapas.length, stages)}
      {part("tarefas", "setup.script_works", script.tarefas.length, works)}
      {part("palavras", "setup.edit_words", null, firmWords)}
      {part("tribunais", "setup.script_courts", script.tribunais.length, courts)}
      {part("sensiveis", "setup.script_sensitive", script.sensiveis.length, sensitive)}
    </Drawer>,
    document.body,
  );
}
