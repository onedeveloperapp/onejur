"use client";

// The step "Roteiros" (parity ID-036): one card per own area of the firm, saying where its script stands. OneJur writes
// each script by itself; the person checks a draft read whole (the kinds of case with their documents and pieces, the
// triage's questions with where each answer goes, the stages, the work outside the lawsuit, the firm's words, the
// courts, the sensitive data) and the conversations of example in the profile's treatment, and publishes it by the
// step's primary, each draft chosen by its switch. A change typed in the person's words turns the primary into asking
// OneJur; a draft is corrected by hand in a panel, which loads when it first opens. A script in force is copied to
// correct or withdrawn with a reason, each an act that says what came of it. What is typed lives in the flow
// (useScriptsStep is called there), so going back or by the list loses nothing. The settings' page "Roteiros das
// áreas" shows the same cards after the setup (ID-A09), to whoever does not manage the account as they stand.
import {
  exampleConversations,
  type AreaScript,
  type ExampleConversation,
  type Treatment,
} from "@onejur/rules/area-script";
import dynamic from "next/dynamic";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { StateLine } from "../../../../ui/state-line.tsx";
import { Switch } from "../../../../ui/switch.tsx";
import { useFresh } from "../../../../ui/use-fresh.ts";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import type { Tone } from "../../../../ui/tone.ts";
import {
  askAreaScriptAction,
  copyAreaScriptAction,
  publishAreaScriptsAction,
  withdrawAreaScriptAction,
  type StepState,
} from "./actions.ts";
import { ScriptPapers } from "./script-papers.tsx";
import type { SetupWord } from "./setup-words.ts";

const ScriptEditor = dynamic(() => import("./script-editor.tsx"), { ssr: false });

type Say = (key: SetupWord, values?: Readonly<Record<string, string | number>>) => string;

/** One own area of the firm as the step reads it. */
export interface ScriptArea {
  id: string;
  name: string;
  covers: string | null;
  draft: { id: string; version: number; script: AreaScript; change: string | null } | null;
  /** The version in force, with the day it was published said as the screen says a day. */
  published: { id: string; version: number; script: AreaScript; day: string } | null;
  writing: "waiting" | "failed" | null;
  /** The papers the firm sent for the script, until the writing reads them. */
  papers: { id: string; name: string }[];
}

export interface ScriptsData {
  /** OneJur waits for the profile approved before it writes; or the firm has no own area. */
  waits: "profile" | "none" | null;
  treatment: Treatment;
  areas: ScriptArea[];
  /** Whoever reads manages the firm account, and may act. */
  canEdit: boolean;
}

type AreaState = "writing" | "draft" | "failed" | "published" | "missing";

function stateOf(area: ScriptArea): AreaState {
  if (area.writing === "waiting") return "writing";
  if (area.draft) return "draft";
  if (area.writing === "failed") return "failed";
  return area.published ? "published" : "missing";
}

const TONE: Record<AreaState, Tone> = {
  writing: "neutral",
  draft: "primary",
  failed: "error",
  published: "success",
  missing: "warning",
};

const SCRIPT_CHANGE_MOST = 1000;
const REASON_MOST = 1000;

function Heading({ children }: { children: string }) {
  return <h4 className="text-text-primary text-sm font-bold">{children}</h4>;
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Heading>{title}</Heading>
      {children}
    </div>
  );
}

/** A script read whole, each part only when it has something. */
export function ScriptView({ script, w }: { script: AreaScript; w: Say }) {
  return (
    <div className="flex flex-col gap-4">
      <Part title={w("setup.script_types")}>
        <ul className="flex flex-col gap-3">
          {script.tipos.map((type) => (
            <li key={type.chave} className="flex flex-col gap-0.5">
              <span className="text-text-primary font-semibold">{type.nome}</span>
              {type.documentos.length > 0 ? (
                <span className="text-text-secondary-dark text-sm">
                  {w("setup.script_documents")}:{" "}
                  {type.documentos
                    .map((document) =>
                      document.essencial ? document.nome : w("setup.script_optional", { name: document.nome }),
                    )
                    .join(" · ")}
                </span>
              ) : null}
              {type.pecas.length > 0 ? (
                <span className="text-text-secondary-dark text-sm">
                  {w("setup.script_pieces")}: {type.pecas.join(" · ")}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </Part>
      {script.perguntas.length > 0 ? (
        <Part title={w("setup.script_questions")}>
          <ol className="flex list-decimal flex-col gap-2 pl-5">
            {script.perguntas.map((question) => (
              <li key={question.chave} className="text-text-primary text-sm">
                <span className="font-semibold">{question.texto}</span>
                <ul className="text-text-secondary-dark mt-1 flex flex-col gap-0.5">
                  {question.opcoes.map((option) => (
                    <li key={option.chave}>
                      {option.texto}: {w(`setup.script_criterion.${option.criterio}`)}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </Part>
      ) : null}
      {script.etapas.length > 0 ? (
        <Part title={w("setup.script_stages")}>
          <ul className="text-text-primary flex flex-col gap-0.5 text-sm">
            {script.etapas.map((stage) => (
              <li key={stage.chave}>
                {stage.nome} · {w(`setup.script_phase.${stage.fase}`)}
              </li>
            ))}
          </ul>
        </Part>
      ) : null}
      {script.tarefas.length > 0 ? (
        <Part title={w("setup.script_works")}>
          <ul className="text-text-primary flex flex-col gap-0.5 text-sm">
            {script.tarefas.map((work) => (
              <li key={work.chave}>
                {work.nome} · {w(`setup.script_phase.${work.fase}`)} · {w(`setup.script_worker.${work.quem}`)}
              </li>
            ))}
          </ul>
        </Part>
      ) : null}
      {script.honorarios ? (
        <Part title={w("setup.script_fees")}>
          <p className="text-text-primary text-sm whitespace-pre-line">{script.honorarios}</p>
        </Part>
      ) : null}
      {script.duvidas ? (
        <Part title={w("setup.script_doubts")}>
          <p className="text-text-primary text-sm whitespace-pre-line">{script.duvidas}</p>
        </Part>
      ) : null}
      {script.recusa ? (
        <Part title={w("setup.script_refusal")}>
          <p className="text-text-primary text-sm">{script.recusa}</p>
        </Part>
      ) : null}
      {script.tribunais.length > 0 ? (
        <Part title={w("setup.script_courts")}>
          <p className="text-text-primary text-sm">
            {script.tribunais.map((court) => [court.tribunal, court.sistema].filter(Boolean).join(" · ")).join(", ")}
          </p>
        </Part>
      ) : null}
      {script.sensiveis.length > 0 ? (
        <Part title={w("setup.script_sensitive")}>
          <ul className="text-text-primary flex flex-col gap-0.5 text-sm">
            {script.sensiveis.map((data, index) => (
              <li key={index}>
                {data.nome}, {w("setup.script_keep", { years: data.guarda_anos })}
              </li>
            ))}
          </ul>
        </Part>
      ) : null}
    </div>
  );
}

/** The conversations of example, drawn as the client reads them: the firm's messages left, the client's right. */
export function ScriptExamples({ conversations, w }: { conversations: ExampleConversation[]; w: Say }) {
  if (conversations.length === 0) return null;
  return (
    <section className="flex flex-col gap-3" aria-label={w("setup.script_examples")}>
      <Heading>{w("setup.script_examples")}</Heading>
      <div className="grid gap-4 lg:grid-cols-2">
        {conversations.map((conversation, index) => (
          <div key={index} className="bg-grey-50 flex flex-col gap-2 rounded-lg p-3">
            <span className="text-text-muted text-sm">{conversation.titulo}</span>
            <ol className="flex flex-col gap-2">
              {conversation.mensagens.map((message, line) => (
                <li
                  key={line}
                  aria-label={w(message.quem === "cliente" ? "setup.script_client" : "setup.script_firm")}
                  className={
                    message.quem === "cliente"
                      ? "bg-background-paper text-text-primary max-w-[85%] self-end rounded-lg rounded-tr-sm px-3 py-2 text-sm whitespace-pre-line"
                      : "bg-primary-tint text-text-primary max-w-[85%] self-start rounded-lg rounded-tl-sm px-3 py-2 text-sm whitespace-pre-line"
                  }
                >
                  {message.texto}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * The state of the step, kept by the flow: the changes typed per area, the drafts left out of publishing, a reason to
 * withdraw being typed, and the acts at once. Returns what the wizard's step needs.
 */
export function useScriptsStep({
  data,
  w,
  settle,
  said,
  refusal,
}: {
  data: ScriptsData;
  w: Say;
  settle: (state: StepState) => boolean;
  said: (field: string) => string | null;
  /** The words of a refusal's code, which the editor's panel says itself. */
  refusal: (code: string) => string;
}) {
  const [changing, setChanging] = useState<Record<string, boolean>>({});
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [left, setLeft] = useState<Record<string, boolean>>({});
  const [reasons, setReasons] = useState<Record<string, string | null>>({});
  // The version each area had withdrawn here: its outcome is said once the card shows another state.
  const [withdrawn, setWithdrawn] = useState<Record<string, string>>({});
  const [busyArea, setBusyArea] = useState<string | null>(null);
  // The draft open in the editor's panel, and the last one saved there: until the page's next read arrives, the card
  // and the panel hold what was saved, so opening it again at once never starts from the text before.
  const [editing, setEditing] = useState<string | null>(null);
  const [edited, setEdited] = useState<{ id: string; script: AreaScript; over: AreaScript } | null>(null);
  const [acting, startActing] = useTransition();
  // A card whose state OneJur changed (a draft arrived, a writing failed) is marked for a few seconds.
  const fresh = useFresh(Object.fromEntries(data.areas.map((area) => [area.id, stateOf(area)])));

  const papersWords = {
    title: w("setup.scripts_papers_title"),
    lead: w("setup.scripts_papers_lead"),
    choose: w("setup.scripts_papers_choose"),
    sending: w("setup.scripts_papers_sending"),
    reading: w("setup.scripts_papers_reading", { names: "{names}" }),
    failed: w("setup.scripts_papers_failed"),
    errors: {
      papers_too_many: w("setup.scripts_papers_too_many"),
      too_large: w("setup.scripts_papers_too_large"),
      type_not_allowed: w("setup.scripts_papers_type"),
      upload_failed: w("setup.scripts_papers_upload_failed"),
    },
  };
  const typed = data.areas.filter((area) => changing[area.id] && (changes[area.id] ?? "").trim() !== "");
  const asking = typed.length > 0;
  const scriptOfDraft = (draft: NonNullable<ScriptArea["draft"]>): AreaScript =>
    edited?.id === draft.id && edited.over === draft.script ? edited.script : draft.script;
  const toPublish = data.areas
    .filter((area) => data.canEdit && stateOf(area) === "draft" && area.draft && !left[area.draft.id])
    .map((area) => ({ area: area.id, version: area.draft!.id }));

  const dropChange = (area: string) => {
    setChanging((current) => ({ ...current, [area]: false }));
    setChanges((current) => ({ ...current, [area]: "" }));
  };

  const act = (area: string, run: () => Promise<StepState>, done?: () => void) => {
    setBusyArea(area);
    startActing(async () => {
      const state = await run();
      if (settle(state)) done?.();
      setBusyArea(null);
    });
  };

  /** Asking sends every change typed and stays, the cards showing OneJur at work; publishing goes on. */
  const save = async (leaving: boolean): Promise<boolean> => {
    if (asking) {
      for (const area of typed) {
        const state = await askAreaScriptAction({ area: area.id, change: (changes[area.id] ?? "").trim() });
        if (!settle(state)) return false;
        dropChange(area.id);
      }
      return leaving;
    }
    if (!leaving && toPublish.length > 0) return settle(await publishAreaScriptsAction(toPublish));
    return true;
  };

  const primaryLabel = (ends: boolean): string | undefined => {
    if (asking) return w("setup.scripts_ask");
    if (toPublish.length === 1) return w(ends ? "setup.scripts_publish_one_end" : "setup.scripts_publish_one");
    if (toPublish.length > 1) {
      return w(ends ? "setup.scripts_publish_many_end" : "setup.scripts_publish_many", { count: toPublish.length });
    }
    return undefined;
  };
  const busyLabel = asking
    ? w("setup.scripts_asking")
    : toPublish.length > 0
      ? w("setup.scripts_publishing")
      : w("setup.working");

  const changeControls = (area: ScriptArea) =>
    changing[area.id] ? (
      <fieldset className="flex flex-col gap-3">
        <TextAreaField
          name={`change-${area.id}`}
          label={w("setup.scripts_change_field")}
          hint={w("setup.scripts_change_hint")}
          maxLength={SCRIPT_CHANGE_MOST}
          rows={3}
          value={changes[area.id] ?? ""}
          onChange={(event) => setChanges((current) => ({ ...current, [area.id]: event.target.value }))}
          error={said(`change:${area.id}`)}
        />
        <Button variant="text" className="self-start" onClick={() => dropChange(area.id)}>
          {w("setup.scripts_drop_change")}
        </Button>
      </fieldset>
    ) : (
      <Button
        variant="outline"
        className="self-start"
        onClick={() => setChanging((current) => ({ ...current, [area.id]: true }))}
      >
        {w("setup.scripts_change")}
      </Button>
    );

  const askOne = (area: ScriptArea, label: SetupWord) => (
    <Button
      variant="outline"
      className="self-start"
      disabled={acting}
      onClick={() => act(area.id, () => askAreaScriptAction({ area: area.id, change: null }))}
    >
      {acting && busyArea === area.id ? w("setup.scripts_asking") : w(label)}
    </Button>
  );

  const card = (area: ScriptArea) => {
    const state = stateOf(area);
    const reason = reasons[area.id];
    return (
      <section
        key={area.id}
        aria-label={area.name}
        className={`bg-background-paper flex flex-col gap-4 rounded-lg border p-4 transition-colors duration-700 ${
          fresh(area.id) ? "border-primary ring-primary-light ring-2" : "border-grey-200"
        }`}
      >
        <header className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-text-primary text-base font-bold">{area.name}</h3>
            <Chip tone={TONE[state]}>{w(`setup.scripts_state.${state}`)}</Chip>
          </div>
          {area.covers ? <p className="text-text-muted text-sm">{area.covers}</p> : null}
        </header>

        {data.canEdit && (state !== "writing" || area.papers.length > 0) ? (
          <ScriptPapers
            area={area.id}
            papers={area.papers}
            writing={state === "writing"}
            words={papersWords}
            settle={settle}
          />
        ) : null}

        {state === "writing" ? (
          <StateLine
            doing={area.draft || area.published ? w("setup.scripts_rewriting") : w("setup.scripts_writing")}
            progress={w("setup.scripts_writing_line")}
          />
        ) : null}

        {state === "failed" ? (
          <div className="flex flex-col gap-3">
            <Notice tone="error">{w("setup.scripts_failed")}</Notice>
            {data.canEdit ? askOne(area, "setup.scripts_retry") : null}
          </div>
        ) : null}

        {state === "missing" ? (
          <div className="flex flex-col gap-3">
            {withdrawn[area.id] ? <Notice tone="success">{w("setup.scripts_withdrawn")}</Notice> : null}
            <Notice tone="info">{w("setup.scripts_missing")}</Notice>
            {data.canEdit ? askOne(area, "setup.scripts_ask_one") : null}
          </div>
        ) : null}

        {state === "draft" && area.draft && !data.canEdit ? (
          <Notice tone="info">{w("setup.scripts_waits_manager")}</Notice>
        ) : null}

        {state === "draft" && area.draft && data.canEdit ? (
          <>
            {edited?.id === area.draft.id ? <Notice tone="success">{w("setup.scripts_edited")}</Notice> : null}
            {area.writing === "failed" ? <Notice tone="error">{w("setup.scripts_change_failed")}</Notice> : null}
            <Notice tone="warning">{w("setup.scripts_check")}</Notice>
            <ScriptView script={scriptOfDraft(area.draft)} w={w} />
            <ScriptExamples
              conversations={exampleConversations(scriptOfDraft(area.draft), area.name, data.treatment)}
              w={w}
            />
            <Switch
              label={w("setup.scripts_publish_switch")}
              hint={w("setup.scripts_publish_hint")}
              checked={!left[area.draft.id]}
              onChange={(event) => {
                const id = area.draft!.id;
                setLeft((current) => ({ ...current, [id]: !event.target.checked }));
              }}
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setEditing(area.draft!.id)}>
                {w("setup.scripts_edit")}
              </Button>
              {changing[area.id] ? null : changeControls(area)}
            </div>
            {changing[area.id] ? changeControls(area) : null}
            {editing === area.draft.id ? (
              <ScriptEditor
                areaName={area.name}
                version={area.draft.id}
                initial={scriptOfDraft(area.draft)}
                w={w}
                refusal={refusal}
                onClose={() => setEditing(null)}
                onSaved={(script) => {
                  setEdited({ id: area.draft!.id, script, over: area.draft!.script });
                  setEditing(null);
                  settle({ code: null, field: null });
                }}
              />
            ) : null}
          </>
        ) : null}

        {state === "published" && area.published ? (
          <>
            {withdrawn[area.id] && withdrawn[area.id] !== area.published.id ? (
              <Notice tone="success">{w("setup.scripts_withdrawn")}</Notice>
            ) : null}
            <Notice tone="success">{w("setup.scripts_in_force", { day: area.published.day })}</Notice>
            <details className="group flex flex-col gap-3">
              <summary className="text-primary cursor-pointer text-sm font-semibold">{w("setup.scripts_show")}</summary>
              <div className="mt-3 flex flex-col gap-4">
                <ScriptView script={area.published.script} w={w} />
                <ScriptExamples
                  conversations={exampleConversations(area.published.script, area.name, data.treatment)}
                  w={w}
                />
              </div>
            </details>
            {!data.canEdit ? null : reason === undefined || reason === null ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={acting}
                  onClick={() =>
                    act(area.id, () => copyAreaScriptAction({ area: area.id, version: area.published!.id }))
                  }
                >
                  {acting && busyArea === area.id ? w("setup.scripts_copying") : w("setup.scripts_copy")}
                </Button>
                {changing[area.id] ? null : (
                  <Button variant="outline" onClick={() => setChanging((current) => ({ ...current, [area.id]: true }))}>
                    {w("setup.scripts_change")}
                  </Button>
                )}
                <Button variant="text" onClick={() => setReasons((current) => ({ ...current, [area.id]: "" }))}>
                  {w("setup.scripts_withdraw")}
                </Button>
              </div>
            ) : (
              <fieldset className="flex flex-col gap-3">
                <TextAreaField
                  name={`reason-${area.id}`}
                  label={w("setup.scripts_withdraw_field")}
                  hint={w("setup.scripts_withdraw_hint")}
                  maxLength={REASON_MOST}
                  rows={2}
                  value={reason}
                  onChange={(event) => setReasons((current) => ({ ...current, [area.id]: event.target.value }))}
                  error={said(`reason:${area.id}`)}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={acting}
                    onClick={() =>
                      act(
                        area.id,
                        () =>
                          withdrawAreaScriptAction({
                            area: area.id,
                            version: area.published!.id,
                            reason: reason.trim(),
                          }),
                        () => {
                          setReasons((current) => ({ ...current, [area.id]: null }));
                          setWithdrawn((current) => ({ ...current, [area.id]: area.published!.id }));
                        },
                      )
                    }
                  >
                    {acting && busyArea === area.id
                      ? w("setup.scripts_withdrawing")
                      : w("setup.scripts_withdraw_confirm")}
                  </Button>
                  <Button variant="text" onClick={() => setReasons((current) => ({ ...current, [area.id]: null }))}>
                    {w("setup.scripts_drop_withdraw")}
                  </Button>
                </div>
              </fieldset>
            )}
            {changing[area.id] ? changeControls(area) : null}
          </>
        ) : null}

        {said(`area:${area.id}`) ? <Notice tone="error">{said(`area:${area.id}`)}</Notice> : null}
      </section>
    );
  };

  const content = (
    <>
      {data.waits === "profile" ? <Notice tone="info">{w("setup.scripts_waits")}</Notice> : null}
      {data.waits === "none" ? <Notice tone="info">{w("setup.scripts_none")}</Notice> : null}
      {data.waits === null ? <div className="flex flex-col gap-4">{data.areas.map(card)}</div> : null}
    </>
  );

  return { asking, toPublish, primaryLabel, busyLabel, canAdvance: !acting, save, content };
}
