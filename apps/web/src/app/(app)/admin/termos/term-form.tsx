"use client";

// Writing a version of a legal text (parity OP-024): the title and the text, then how the person will read it, and
// only then the publishing, since what is published is frozen. Going back to write loses nothing.
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { Prose } from "../../../../ui/prose.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import { publishTermAction } from "./actions.ts";

export interface TermFormWords {
  title: string;
  body: string;
  bodyHint: string;
  check: string;
  consequence: string;
  back: string;
  publish: string;
  publishing: string;
  published: string;
  failed: string;
  errors: Record<string, string>;
}

export function TermForm({
  termKey,
  title: firstTitle,
  body: firstBody,
  words,
}: {
  termKey: string;
  title: string;
  body: string;
  words: TermFormWords;
}) {
  const [title, setTitle] = useState(firstTitle);
  const [body, setBody] = useState(firstBody);
  const [reading, setReading] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [version, setVersion] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const error = code ? (words.errors[code] ?? words.failed) : null;

  const publish = () =>
    start(async () => {
      const done = await publishTermAction({ key: termKey, title, body }).catch(() => ({
        code: "failed",
        version: null,
      }));
      setCode(done.code);
      if (done.code) setReading(false);
      else setVersion(done.version);
    });

  if (version !== null) {
    return <Notice tone="success">{words.published.replace("{version}", String(version))}</Notice>;
  }
  if (reading) {
    return (
      <div className="flex flex-col gap-4">
        <div className="border-grey-100 max-h-[32rem] overflow-y-auto rounded-md border p-5" tabIndex={0}>
          <h2 className="text-text-primary-dark mb-4 text-2xl font-extrabold">{title}</h2>
          <Prose text={body} />
        </div>
        <p className="text-text-secondary-dark text-sm">{words.consequence}</p>
        <div className="flex flex-wrap gap-3">
          <Button onClick={publish} disabled={pending}>
            {pending ? words.publishing : words.publish}
          </Button>
          <Button variant="outline" onClick={() => setReading(false)} disabled={pending}>
            {words.back}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setCode(null);
        setReading(true);
      }}
    >
      <Field
        name="title"
        label={words.title}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        required
        minLength={3}
        maxLength={120}
        error={code === "term_title_invalid" ? error : null}
      />
      <TextAreaField
        name="body"
        label={words.body}
        hint={words.bodyHint}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={18}
        required
        minLength={50}
        maxLength={100_000}
        error={code === "term_body_invalid" ? error : null}
      />
      {error && code !== "term_title_invalid" && code !== "term_body_invalid" ? (
        <Notice tone="error">{error}</Notice>
      ) : null}
      <Button type="submit" variant="outline" className="self-start">
        {words.check}
      </Button>
    </form>
  );
}
