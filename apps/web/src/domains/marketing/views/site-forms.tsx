"use client";

// The small forms of the Site (parity MK-055, MK-056, MK-059, MK-061): "Montar o site", with what the site should say;
// the firm's own domain; a site to read now, which is where the site the firm already has is given; an article asked
// on a subject of the attendance, with who signs it. Each sends what the person gave and confirmed, never a proposal they did not answer
// (the product rule "propose, never ask for a technical fact"), and reads the page again once the database said yes.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { Notice } from "../../../ui/notice.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";

type Settled = { code: string | null };
type Words = Record<string, string>;

const say = (words: Words, key: string, values?: Record<string, string | number>) =>
  values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");

/** A refusal's words: the form's own for its code first, then the domain's, then the general ones. */
export const refusalWords = (words: Words, head: string, code: string): string =>
  words[`${head}error_${code}`] ?? words[`error.${code}`] ?? words["error.failed"] ?? "";

export interface SiteStart {
  note: string | null;
  currentUrl: string | null;
  currentFrom: "profile" | "email" | "person" | null;
}

export function SiteBuildForm({
  again,
  note,
  start,
  limits,
  words,
}: {
  /** Whether the site was asked before: the button says "Montar de novo" and what it does. */
  again: boolean;
  /** What the firm said the last time. */
  note: string | null;
  start: (input: SiteStart) => Promise<Settled>;
  limits: { note: number };
  words: Words;
}) {
  const router = useRouter();
  const [text, setText] = useState(note ?? "");
  const [said, setSaid] = useState<string | null>(null);
  const [pending, run] = useTransition();

  // The site the firm already has is given and confirmed in one place, the reading of the site (SiteDiagnosisForm):
  // "Montar o site" sends only what the site should say, never an address the person did not read.
  const submit = () =>
    run(async () => {
      setSaid(null);
      const result = await start({ note: text.trim() || null, currentUrl: null, currentFrom: null }).catch(() => ({
        code: "failed",
      }));
      if (result.code) {
        setSaid(refusalWords(words, "sitef.", result.code));
        return;
      }
      router.refresh();
    });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <TextAreaField
        name="site-nota"
        label={say(words, "sitef.note_label")}
        hint={say(words, "sitef.note_hint")}
        maxLength={limits.note}
        rows={3}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {again ? <p className="text-text-secondary-dark m-0 text-sm">{say(words, "sitef.again_line")}</p> : null}
      {said ? <Notice tone="error">{said}</Notice> : null}
      <span>
        <Button type="submit" disabled={pending}>
          {pending ? say(words, "sitef.working") : say(words, again ? "sitef.again" : "sitef.start")}
        </Button>
      </span>
    </form>
  );
}

/** The firm's own domain (MK-061): the name of its www, read by OneJur within minutes. */
export function SiteDomainForm({
  initial,
  save,
  cancel,
  most,
  words,
}: {
  initial: string;
  save: (host: string) => Promise<Settled>;
  /** Where the form closes to, when it changes a domain already given. */
  cancel: { href: string; label: string } | null;
  most: number;
  words: Words;
}) {
  const router = useRouter();
  const [host, setHost] = useState(initial);
  const [said, setSaid] = useState<string | null>(null);
  const [pending, run] = useTransition();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        run(async () => {
          setSaid(null);
          const result = await save(host).catch(() => ({ code: "failed" }));
          if (result.code) {
            setSaid(refusalWords(words, "sitedom.", result.code));
            return;
          }
          if (cancel) router.push(cancel.href, { scroll: false });
          router.refresh();
        });
      }}
    >
      <Field
        name="site-dominio"
        label={say(words, "sitedom.label")}
        hint={say(words, "sitedom.hint")}
        placeholder={say(words, "sitedom.placeholder")}
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        maxLength={most}
        required
        value={host}
        error={said}
        onChange={(event) => setHost(event.target.value)}
      />
      <span className="flex flex-wrap gap-2">
        <Button type="submit" variant="outline" disabled={pending || host.trim().length < 4}>
          {pending ? say(words, "sitedom.saving") : say(words, "sitedom.save")}
        </Button>
        {cancel ? (
          <Button variant="text" disabled={pending} onClick={() => router.push(cancel.href, { scroll: false })}>
            {cancel.label}
          </Button>
        ) : null}
      </span>
    </form>
  );
}

/** A site to read now (MK-055): the address typed, read as Google and the AI search engines read it. */
export function SiteDiagnosisForm({
  initial,
  ask,
  most,
  words,
}: {
  initial: string;
  ask: (url: string) => Promise<Settled>;
  most: number;
  words: Words;
}) {
  const router = useRouter();
  const [url, setUrl] = useState(initial);
  const [said, setSaid] = useState<string | null>(null);
  const [pending, run] = useTransition();
  return (
    <form
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
      onSubmit={(event) => {
        event.preventDefault();
        run(async () => {
          setSaid(null);
          const result = await ask(url).catch(() => ({ code: "failed" }));
          if (result.code) {
            setSaid(refusalWords(words, "sitediag.", result.code));
            return;
          }
          router.refresh();
        });
      }}
    >
      <Field
        name="site-diagnostico"
        className="min-w-0 flex-1"
        label={say(words, "sitediag.url_label")}
        hint={said ? undefined : say(words, "sitediag.url_hint")}
        inputMode="url"
        autoComplete="url"
        spellCheck={false}
        maxLength={most}
        required
        value={url}
        error={said}
        onChange={(event) => setUrl(event.target.value)}
      />
      <Button type="submit" variant="outline" disabled={pending || url.trim().length < 4}>
        {pending ? say(words, "sitediag.working") : say(words, "sitediag.read")}
      </Button>
    </form>
  );
}

/** An article asked on a subject of the attendance (MK-059), signed by a lawyer who agreed to appear. */
export function SiteTopicAsk({
  label,
  authors,
  me,
  ask,
  words,
}: {
  /** The subject, for the form's name. */
  label: string;
  authors: readonly { id: string; name: string }[];
  /** This person, chosen first when they may sign. */
  me: string;
  ask: (author: string) => Promise<Settled>;
  words: Words;
}) {
  const router = useRouter();
  const [author, setAuthor] = useState(authors.some((one) => one.id === me) ? me : (authors[0]?.id ?? ""));
  const [said, setSaid] = useState<string | null>(null);
  const [pending, run] = useTransition();
  if (authors.length === 0) return null;
  return (
    <form
      aria-label={label}
      className="flex flex-col gap-2 sm:flex-row sm:items-end"
      onSubmit={(event) => {
        event.preventDefault();
        run(async () => {
          setSaid(null);
          const result = await ask(author).catch(() => ({ code: "failed" }));
          if (result.code) {
            setSaid(refusalWords(words, "sitetop.", result.code));
            return;
          }
          router.refresh();
        });
      }}
    >
      {authors.length > 1 ? (
        <SelectField
          name={`autor-${label}`}
          className="min-w-0 sm:w-56"
          label={say(words, "sitetop.author")}
          options={authors.map((one) => ({ value: one.id, label: one.name }))}
          value={author}
          error={said}
          onChange={(event) => setAuthor(event.target.value)}
        />
      ) : null}
      <Button type="submit" variant="outline" size="sm" disabled={pending || !author}>
        {pending ? say(words, "sitetop.working") : say(words, "sitetop.ask")}
      </Button>
      {said && authors.length <= 1 ? (
        <span role="alert" className="text-text-primary flex items-center gap-1.5 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {said}
        </span>
      ) : null}
    </form>
  );
}
