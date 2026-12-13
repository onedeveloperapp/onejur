"use client";

// A model of the firm's library written or changed (parity IA-053): what it writes and for which use (the kind of
// lawsuit, the kind of piece, the area, or the module chosen and its problem), whether OneJur writes from it, and its
// text, with the marks its kind takes offered to put where the cursor is. A mark its kind does not take is said as it
// is typed, by the same rule the command checks (@onejur/rules/modelos), and what is left to complete in each case is
// listed. The outcome is said where the person acted; nothing typed is lost when the database refuses.
import { gapsOf, isPieceDocument, marksOf, modelMarks, unknownMarks, type ModelDocument } from "@onejur/rules/modelos";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { Switch } from "../../../../../ui/switch.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { saveModelAction, type ModelInput } from "../actions.ts";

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
  useDefaultHint: string;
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
  saved: string;
  failed: string;
  errors: Record<string, string>;
}

export interface ModelFormOptions {
  documents: { value: string; label: string }[];
  kinds: { value: string; label: string }[];
  pieceKinds: { value: string; label: string }[];
  areas: { value: string; label: string }[];
  problems: { value: string; label: string }[];
}

const BODY_ID = "campo-modelo-texto";

export function ModelForm({
  initial,
  options,
  words,
}: {
  initial: ModelInput;
  options: ModelFormOptions;
  words: ModelFormWords;
}) {
  const router = useRouter();
  const [input, setInput] = useState<ModelInput>(initial);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const document = input.document as ModelDocument;
  const piece = isPieceDocument(document);
  const unknown = unknownMarks(input.body, document);
  const gaps = gapsOf(input.body);
  const set = <K extends keyof ModelInput>(key: K, value: ModelInput[K]) =>
    setInput((was) => ({ ...was, [key]: value }));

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
    const sent: ModelInput = {
      ...input,
      proceedingKind: piece ? input.proceedingKind : null,
      pieceKind: document === "peca_processo" ? input.pieceKind : null,
      area: document === "peticao" && !input.module ? input.area : null,
      problem: document === "peticao" && input.module ? input.problem : null,
    };
    const done = await saveModelAction(sent).catch(() => null);
    setBusy(false);
    if (!done) return setSaid(words.failed);
    if (!done.ok) return setSaid(words.errors[done.code] ?? words.failed);
    setSaid(words.saved);
    if (input.id === null) {
      const query = input.module ? `?modulo=${encodeURIComponent(input.module)}&guardado=1` : "?guardado=1";
      start(() => router.replace(`/biblioteca/modelos/${done.id}${query}`));
    } else {
      start(() => router.refresh());
    }
  };

  return (
    <div className="flex flex-col gap-4">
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
        hint={words.useDefaultHint}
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
