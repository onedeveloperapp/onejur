"use client";

// The operator's forms of the platform's content (parity IA-054): a model (what it writes and for which use, its module,
// its text with the marks its kind takes, the instruction of a piece of the process, whether it is the default of its
// use and whether it is still provisional) and a source (as a piece cites it, with its official address). A mark the
// kind does not take is said as it is typed; nothing typed is lost when the database refuses.
import { isPieceDocument, modelMarks, unknownMarks, type ModelDocument } from "@onejur/rules/modelos";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { Switch } from "../../../../ui/switch.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import {
  savePlatformModelAction,
  savePlatformSourceAction,
  type PlatformModelInput,
  type PlatformSourceInput,
} from "./actions.ts";

type Option = { value: string; label: string };

export interface ContentWords {
  name: string;
  document: string;
  kind: string;
  kindAny: string;
  pieceKind: string;
  module: string;
  moduleNone: string;
  body: string;
  marks: string;
  marksUnknown: string;
  instructions: string;
  isDefault: string;
  provisional: string;
  save: string;
  saving: string;
  saved: string;
  citation: string;
  title: string;
  quote: string;
  quoteBefore: string;
  url: string;
  note: string;
  inForce: string;
  saveSource: string;
  savedSource: string;
  failed: string;
  errors: Record<string, string>;
}

export function PlatformModelForm({
  initial,
  documents,
  kinds,
  pieceKinds,
  modules,
  words,
}: {
  initial: PlatformModelInput;
  documents: Option[];
  kinds: Option[];
  pieceKinds: Option[];
  modules: Option[];
  words: ContentWords;
}) {
  const router = useRouter();
  const [input, setInput] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const document = input.document as ModelDocument;
  const unknown = unknownMarks(input.body, document);
  const set = <K extends keyof PlatformModelInput>(key: K, value: PlatformModelInput[K]) =>
    setInput((was) => ({ ...was, [key]: value }));
  const save = async () => {
    setBusy(true);
    setSaid(null);
    const done = await savePlatformModelAction(input).catch(() => null);
    setBusy(false);
    if (!done) return setSaid(words.failed);
    if (!done.ok) return setSaid(words.errors[done.code] ?? words.failed);
    setSaid(words.saved);
    start(() => router.replace(`/admin/conteudo#modelo-${done.id}`));
  };
  return (
    <div className="border-grey-100 flex flex-col gap-3 rounded-lg border p-4">
      <Field
        name="plataforma-nome"
        label={words.name}
        value={input.name}
        maxLength={120}
        onChange={(e) => set("name", e.target.value)}
      />
      <SelectField
        name="plataforma-documento"
        label={words.document}
        options={documents}
        value={input.document}
        onChange={(e) => set("document", e.target.value)}
      />
      {isPieceDocument(document) ? (
        <SelectField
          name="plataforma-processo"
          label={words.kind}
          options={[{ value: "", label: words.kindAny }, ...kinds]}
          value={input.proceedingKind ?? ""}
          onChange={(e) => set("proceedingKind", e.target.value || null)}
        />
      ) : null}
      {document === "peca_processo" ? (
        <SelectField
          name="plataforma-tipo-peca"
          label={words.pieceKind}
          options={pieceKinds}
          value={input.pieceKind ?? ""}
          onChange={(e) => set("pieceKind", e.target.value || null)}
        />
      ) : null}
      <SelectField
        name="plataforma-modulo"
        label={words.module}
        options={[{ value: "", label: words.moduleNone }, ...modules]}
        value={input.module ?? ""}
        onChange={(e) => set("module", e.target.value || null)}
      />
      <p className="text-text-muted m-0 text-xs">
        {words.marks}: {modelMarks(document).join(", ")}
      </p>
      {unknown.length > 0 ? (
        <p role="status" className="text-text-primary m-0 text-sm">
          {words.marksUnknown.replace("{marks}", unknown.map((m) => `[[${m}]]`).join(", "))}
        </p>
      ) : null}
      <TextAreaField
        name="plataforma-texto"
        label={words.body}
        value={input.body}
        rows={14}
        maxLength={200000}
        onChange={(e) => set("body", e.target.value)}
      />
      {document === "peca_processo" ? (
        <TextAreaField
          name="plataforma-instrucao"
          label={words.instructions}
          value={input.instructions}
          rows={3}
          maxLength={4000}
          onChange={(e) => set("instructions", e.target.value)}
        />
      ) : null}
      <Switch label={words.isDefault} checked={input.isDefault} onChange={(e) => set("isDefault", e.target.checked)} />
      <Switch
        label={words.provisional}
        checked={input.provisional}
        onChange={(e) => set("provisional", e.target.checked)}
      />
      <span className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void save()} disabled={busy || unknown.length > 0}>
          {busy ? words.saving : words.save}
        </Button>
        {said ? (
          <span role="status" className="text-text-primary text-sm">
            {said}
          </span>
        ) : null}
      </span>
    </div>
  );
}

const EMPTY_SOURCE: PlatformSourceInput = {
  citation: "",
  title: "",
  quote: "",
  quoteBefore: "",
  sourceUrl: "",
  note: "",
  inForceFrom: null,
  module: null,
};

export function PlatformSourceForm({ modules, words }: { modules: Option[]; words: ContentWords }) {
  const router = useRouter();
  const [input, setInput] = useState(EMPTY_SOURCE);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const set = <K extends keyof PlatformSourceInput>(key: K, value: PlatformSourceInput[K]) =>
    setInput((was) => ({ ...was, [key]: value }));
  const save = async () => {
    setBusy(true);
    setSaid(null);
    const done = await savePlatformSourceAction(input).catch(() => null);
    setBusy(false);
    if (!done) return setSaid(words.failed);
    if (!done.ok) return setSaid(words.errors[done.code] ?? words.failed);
    setInput(EMPTY_SOURCE);
    setSaid(words.savedSource.replace("{citation}", done.citation));
    start(() => router.refresh());
  };
  return (
    <div className="border-grey-100 flex flex-col gap-3 rounded-lg border p-4">
      <Field
        name="fonte-citacao"
        label={words.citation}
        value={input.citation}
        maxLength={300}
        onChange={(e) => set("citation", e.target.value)}
      />
      <Field
        name="fonte-titulo"
        label={words.title}
        value={input.title}
        maxLength={300}
        onChange={(e) => set("title", e.target.value)}
      />
      <Field
        name="fonte-endereco"
        label={words.url}
        type="url"
        value={input.sourceUrl}
        maxLength={500}
        onChange={(e) => set("sourceUrl", e.target.value)}
      />
      <TextAreaField
        name="fonte-trecho"
        label={words.quote}
        value={input.quote}
        rows={3}
        maxLength={4000}
        onChange={(e) => set("quote", e.target.value)}
      />
      <TextAreaField
        name="fonte-anterior"
        label={words.quoteBefore}
        value={input.quoteBefore}
        rows={2}
        maxLength={4000}
        onChange={(e) => set("quoteBefore", e.target.value)}
      />
      <Field
        name="fonte-vigencia"
        label={words.inForce}
        type="date"
        value={input.inForceFrom ?? ""}
        onChange={(e) => set("inForceFrom", e.target.value || null)}
      />
      <TextAreaField
        name="fonte-nota"
        label={words.note}
        value={input.note}
        rows={2}
        maxLength={1000}
        onChange={(e) => set("note", e.target.value)}
      />
      <SelectField
        name="fonte-modulo"
        label={words.module}
        options={[{ value: "", label: words.moduleNone }, ...modules]}
        value={input.module ?? ""}
        onChange={(e) => set("module", e.target.value || null)}
      />
      <span className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void save()} disabled={busy || input.citation.trim() === ""}>
          {busy ? words.saving : words.saveSource}
        </Button>
        {said ? (
          <span role="status" className="text-text-primary text-sm">
            {said}
          </span>
        ) : null}
      </span>
    </div>
  );
}
