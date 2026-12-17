"use client";

// A model of the firm's library written or changed (parity IA-053): what it writes and for which use (the kind of
// lawsuit, the kind of piece, the area, or the module chosen and its problem), whether OneJur writes from it, and its
// text, with the marks its kind takes offered to put where the cursor is. A mark its kind does not take is said as it
// is typed, by the same rule the command checks (@onejur/rules/modelos), and what is left to complete in each case is
// listed. "O OneJur escreve deste modelo" says which model of the same use it takes the place of, and comes ticked only
// where the firm has none of its own for that use. The outcome is said where the person acted, with its time, and
// stays after the page is read again (the form is mounted again only for another model); nothing typed is lost: the
// database's refusal keeps it, leaving asks first (useLeaveGuard), and the text is kept in the tab and offered back.
import { gapsOf, isPieceDocument, marksOf, modelMarks, unknownMarks, type ModelDocument } from "@onejur/rules/modelos";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { Switch } from "../../../../../ui/switch.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { clock } from "../../../../../ui/time.ts";
import { saveModelAction, type ModelInput } from "../actions.ts";
import { LeaveQuestion, useLeaveGuard, type LeaveWords } from "./leave-guard.tsx";

export interface ModelFormWords {
  name: string;
  document: string;
  kind: string;
  kindAny: string;
  pieceKind: string;
  pieceKindPick: string;
  area: string;
  areaAny: string;
  moduleLine: string | null;
  problem: string;
  problemAny: string;
  useDefault: string;
  /** With no model of the firm's own for the use: what ticking it does. */
  useDefaultHint: string;
  /** "Passa a valer no lugar de {name}." */
  useDefaultReplaces: string;
  body: string;
  bodyHint: string;
  marks: string;
  markInsert: string;
  marksUnknown: string;
  gaps: string;
  /** A paper whose marks name the lawsuit's opponent or subject waits for the planned lawsuit. */
  laterMarks: string;
  save: string;
  saving: string;
  /** "Modelo guardado às {time}." */
  savedAt: string;
  failed: string;
  leave: LeaveWords;
  /** "Há um texto deste modelo que você não guardou, de {time}." */
  draftFound: string;
  draftRestore: string;
  draftDrop: string;
  errors: Record<string, string>;
}

export interface ModelFormOptions {
  documents: { value: string; label: string }[];
  kinds: { value: string; label: string }[];
  pieceKinds: { value: string; label: string }[];
  areas: { value: string; label: string }[];
  problems: { value: string; label: string }[];
}

/** A model of the firm's that OneJur writes a use from, with the use it answers. */
export interface FirmDefault {
  id: string;
  name: string;
  document: string;
  proceeding_kind: string | null;
  piece_kind: string | null;
  area_id: string | null;
  module_key: string | null;
  problem: string | null;
}

const BODY_ID = "campo-modelo-texto";

/** The model as it is sent: only what its kind of document takes (the database clears the rest the same way). */
function sendable(input: ModelInput): ModelInput {
  const document = input.document as ModelDocument;
  return {
    ...input,
    proceedingKind: isPieceDocument(document) ? input.proceedingKind : null,
    pieceKind: document === "peca_processo" ? input.pieceKind : null,
    area: document === "peticao" && !input.module ? input.area : null,
    problem: document === "peticao" && input.module ? input.problem : null,
  };
}

/** The firm's default of the same use (private.model_write moves it), when there is one other than this model. */
function defaultOfUse(input: ModelInput, defaults: readonly FirmDefault[]): FirmDefault | null {
  const use = sendable(input);
  return (
    defaults.find(
      (m) =>
        m.id !== input.id &&
        m.document === use.document &&
        (m.proceeding_kind ?? null) === (use.proceedingKind ?? null) &&
        (m.piece_kind ?? null) === (use.pieceKind ?? null) &&
        (m.area_id ?? null) === (use.area ?? null) &&
        (m.module_key ?? null) === (use.module ?? null) &&
        (m.problem ?? null) === (use.problem ?? null),
    ) ?? null
  );
}

const same = (a: ModelInput, b: ModelInput) => JSON.stringify(a) === JSON.stringify(b);

interface Draft {
  base: string;
  at: number;
  input: ModelInput;
}

const noSubscribe = () => () => {};

/** The draft this tab kept, when it was written over the same saved text and differs from it. */
function readDraft(raw: string | null, base: string, initial: ModelInput): Draft | null {
  try {
    const parsed = raw ? (JSON.parse(raw) as Draft) : null;
    return parsed && parsed.base === base && !same(parsed.input, initial) ? parsed : null;
  } catch {
    return null;
  }
}

export function ModelForm({
  initial,
  base,
  defaults,
  options,
  words,
}: {
  initial: ModelInput;
  /** The version the editing starts from (the model's last change, or the model copied), which a kept draft must match. */
  base: string;
  defaults: readonly FirmDefault[];
  options: ModelFormOptions;
  words: ModelFormWords;
}) {
  const router = useRouter();
  const draftKey = `onejur:modelo:${initial.id ?? `novo:${initial.fromPlatform ?? ""}:${initial.module ?? ""}`}`;
  // A new model is the default of its use when the firm has none of its own for it; an existing one keeps its choice.
  const [input, setInput] = useState<ModelInput>(() =>
    initial.id === null ? { ...initial, isDefault: defaultOfUse(initial, defaults) === null } : initial,
  );
  const [saved, setSaved] = useState<ModelInput>(input);
  const [typed, setTyped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const dirty = !same(input, saved);
  const guard = useLeaveGuard(dirty);
  // What this tab kept of an editing left without saving, read once the page is in the browser.
  const keptRaw = useSyncExternalStore(
    noSubscribe,
    () => window.sessionStorage.getItem(draftKey),
    () => null,
  );
  const [dropped, setDropped] = useState(false);
  const kept = readDraft(keptRaw, base, initial);
  const offer = kept && !typed && !dropped ? kept : null;

  // The text being written is kept in the tab while it differs from what was saved.
  useEffect(() => {
    if (!typed) return;
    if (dirty) {
      const draft: Draft = { base, at: Date.now(), input };
      window.sessionStorage.setItem(draftKey, JSON.stringify(draft));
    } else {
      window.sessionStorage.removeItem(draftKey);
    }
  }, [typed, dirty, input, base, draftKey]);

  const document = input.document as ModelDocument;
  const piece = isPieceDocument(document);
  const unknown = unknownMarks(input.body, document);
  const gaps = gapsOf(input.body);
  const replaced = input.isDefault ? defaultOfUse(input, defaults) : null;
  const set = <K extends keyof ModelInput>(key: K, value: ModelInput[K]) => {
    setTyped(true);
    setInput((was) => ({ ...was, [key]: value }));
  };
  const forget = () => window.sessionStorage.removeItem(draftKey);

  const insert = (mark: string) => {
    const area = window.document.getElementById(BODY_ID) as HTMLTextAreaElement | null;
    const at = area ? area.selectionStart : input.body.length;
    const end = area ? area.selectionEnd : input.body.length;
    const text = `[[${mark}]]`;
    set("body", input.body.slice(0, at) + text + input.body.slice(end));
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(at + text.length, at + text.length);
    });
  };

  const save = async () => {
    setBusy(true);
    setSaid(null);
    const sent = sendable(input);
    const done = await saveModelAction(sent).catch(() => null);
    setBusy(false);
    if (!done) return setSaid(words.failed);
    if (!done.ok) return setSaid(words.errors[done.code] ?? words.failed);
    setSaved(input);
    forget();
    setSaid(words.savedAt.replace("{time}", clock(new Date())));
    if (input.id === null) {
      const query = input.module ? `?modulo=${encodeURIComponent(input.module)}&guardado=1` : "?guardado=1";
      start(() => router.replace(`/biblioteca/modelos/${done.id}${query}`));
    } else {
      start(() => router.refresh());
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {offer ? (
        <div role="status" className="bg-primary-tint flex flex-col gap-2 rounded-md px-3.5 py-3">
          <p className="text-text-primary m-0 text-sm font-semibold">
            {words.draftFound.replace("{time}", clock(offer.at))}
          </p>
          <span className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => {
                setTyped(true);
                setInput(offer.input);
              }}
            >
              {words.draftRestore}
            </Button>
            <Button
              size="sm"
              variant="text"
              onClick={() => {
                setDropped(true);
                forget();
              }}
            >
              {words.draftDrop}
            </Button>
          </span>
        </div>
      ) : null}
      <Field
        name="modelo-nome"
        label={words.name}
        value={input.name}
        maxLength={120}
        onChange={(event) => set("name", event.target.value)}
      />
      <SelectField
        name="modelo-documento"
        label={words.document}
        options={options.documents}
        value={input.document}
        onChange={(event) => set("document", event.target.value)}
      />
      {piece ? (
        <SelectField
          name="modelo-processo"
          label={words.kind}
          options={[{ value: "", label: words.kindAny }, ...options.kinds]}
          value={input.proceedingKind ?? ""}
          onChange={(event) => set("proceedingKind", event.target.value || null)}
        />
      ) : null}
      {document === "peca_processo" ? (
        <SelectField
          name="modelo-tipo-peca"
          label={words.pieceKind}
          placeholder={words.pieceKindPick}
          options={options.pieceKinds}
          value={input.pieceKind ?? ""}
          onChange={(event) => set("pieceKind", event.target.value || null)}
        />
      ) : null}
      {document === "peticao" && !input.module && options.areas.length > 0 ? (
        <SelectField
          name="modelo-area"
          label={words.area}
          options={[{ value: "", label: words.areaAny }, ...options.areas]}
          value={input.area ?? ""}
          onChange={(event) => set("area", event.target.value || null)}
        />
      ) : null}
      {words.moduleLine ? <p className="text-text-secondary-dark m-0 text-sm">{words.moduleLine}</p> : null}
      {document === "peticao" && input.module && options.problems.length > 0 ? (
        <SelectField
          name="modelo-problema"
          label={words.problem}
          options={[{ value: "", label: words.problemAny }, ...options.problems]}
          value={input.problem ?? ""}
          onChange={(event) => set("problem", event.target.value || null)}
        />
      ) : null}
      <Switch
        label={words.useDefault}
        hint={replaced ? words.useDefaultReplaces.replace("{name}", replaced.name) : words.useDefaultHint}
        checked={input.isDefault}
        onChange={(event) => set("isDefault", event.target.checked)}
      />
      <div className="flex flex-col gap-2">
        <span className="text-text-primary text-sm font-semibold">{words.marks}</span>
        <span className="flex flex-wrap gap-2">
          {modelMarks(document).map((mark) => (
            <button
              key={mark}
              type="button"
              aria-label={words.markInsert.replace("{mark}", mark)}
              onClick={() => insert(mark)}
              className="border-grey-200 bg-background-paper text-text-primary hover:border-primary focus-visible:outline-primary rounded-full border px-3 py-1 font-mono text-xs focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {mark}
            </button>
          ))}
        </span>
        {unknown.length > 0 ? (
          <p role="status" className="text-text-primary m-0 flex items-center gap-1.5 text-sm">
            <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
            {words.marksUnknown.replace("{marks}", unknown.map((mark) => `[[${mark}]]`).join(", "))}
          </p>
        ) : null}
      </div>
      <TextAreaField
        id={BODY_ID}
        name="modelo-texto"
        label={words.body}
        hint={words.bodyHint}
        value={input.body}
        rows={18}
        maxLength={200000}
        onChange={(event) => set("body", event.target.value)}
      />
      {!piece && marksOf(input.body).some((mark) => mark === "RE" || mark === "OBJETO") ? (
        <p className="text-text-secondary-dark m-0 text-sm">{words.laterMarks}</p>
      ) : null}
      {gaps.length > 0 ? (
        <p className="text-text-secondary-dark m-0 text-sm">
          {words.gaps.replace("{gaps}", gaps.map((gap) => gap.label || gap.mark).join("; "))}
        </p>
      ) : null}
      {guard.asking ? (
        <LeaveQuestion words={words.leave} onKeep={guard.keep} onLeave={() => guard.leave(forget)} />
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void save()} disabled={busy || unknown.length > 0 || input.name.trim() === ""}>
          {busy ? words.saving : words.save}
        </Button>
        {said ? (
          <p role="status" className="text-text-primary m-0 text-sm">
            {said}
          </p>
        ) : null}
      </div>
    </div>
  );
}
