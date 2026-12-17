"use client";

// A verified source added to the library (parity IA-051): typed as a piece cites it, with its title, the passage that
// may be transcribed, the official https address where it was checked and a note; the outcome is said where the person
// acted, with the words the source was kept as, and nothing typed is lost when the reader or the database refuses.
// Who came from a piece to register what it cites (?fonte=) finds the form open with the citation typed, in view, and
// the title to fill next.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import { saveSourceAction, type SourceInput } from "./actions.ts";

export interface SourceWords {
  open: string;
  citation: string;
  citationHint: string;
  title: string;
  quote: string;
  quoteBefore: string;
  inForce: string;
  url: string;
  note: string;
  save: string;
  saving: string;
  cancel: string;
  saved: string;
  failed: string;
  errors: Record<string, string>;
}

const EMPTY: SourceInput = {
  citation: "",
  title: "",
  quote: "",
  quoteBefore: "",
  sourceUrl: "",
  note: "",
  inForceFrom: "",
};

export function SourceForm({ words, initial = "" }: { words: SourceWords; initial?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(initial !== "");
  const [input, setInput] = useState<SourceInput>({ ...EMPTY, citation: initial });
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (initial) box.current?.scrollIntoView({ block: "start" });
  }, [initial]);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const set = (key: keyof SourceInput) => (event: { target: { value: string } }) =>
    setInput((was) => ({ ...was, [key]: event.target.value }));

  const save = async () => {
    setBusy(true);
    setSaid(null);
    const done = await saveSourceAction(input).catch(() => null);
    setBusy(false);
    if (!done) return setSaid(words.failed);
    if (!done.ok) return setSaid(words.errors[done.code] ?? words.failed);
    setInput(EMPTY);
    setOpen(false);
    setSaid(words.saved.replace("{citation}", done.citation));
    start(() => router.refresh());
  };

  if (open === false) {
    return (
      <div className="flex flex-col gap-2">
        <span>
          <Button variant="outline" onClick={() => setOpen(true)}>
            {words.open}
          </Button>
        </span>
        {said ? (
          <p role="status" className="text-text-primary m-0 text-sm">
            {said}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <div ref={box} className="border-grey-100 flex scroll-mt-24 flex-col gap-3 rounded-lg border p-4">
      <Field
        name="fonte-citacao"
        label={words.citation}
        hint={words.citationHint}
        value={input.citation}
        maxLength={300}
        onChange={set("citation")}
      />
      <Field
        name="fonte-titulo"
        label={words.title}
        value={input.title}
        maxLength={300}
        autoFocus={initial !== ""}
        onChange={set("title")}
      />
      <Field
        name="fonte-endereco"
        label={words.url}
        type="url"
        value={input.sourceUrl}
        maxLength={500}
        onChange={set("sourceUrl")}
      />
      <TextAreaField
        name="fonte-trecho"
        label={words.quote}
        value={input.quote}
        rows={3}
        maxLength={4000}
        onChange={set("quote")}
      />
      <TextAreaField
        name="fonte-anterior"
        label={words.quoteBefore}
        value={input.quoteBefore}
        rows={2}
        maxLength={4000}
        onChange={set("quoteBefore")}
      />
      <Field
        name="fonte-vigencia"
        label={words.inForce}
        type="date"
        value={input.inForceFrom}
        onChange={set("inForceFrom")}
      />
      <TextAreaField
        name="fonte-nota"
        label={words.note}
        value={input.note}
        rows={2}
        maxLength={1000}
        onChange={set("note")}
      />
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => void save()} disabled={busy || input.citation.trim() === ""}>
          {busy ? words.saving : words.save}
        </Button>
        <Button variant="text" onClick={() => setOpen(false)} disabled={busy}>
          {words.cancel}
        </Button>
      </div>
      {said ? (
        <p role="status" className="text-text-primary m-0 text-sm">
          {said}
        </p>
      ) : null}
    </div>
  );
}
