"use client";

// The search at the top of the logged area (parity CA-097): typed, it asks after a short pause and drops the question
// a newer one replaces; people first, then cases, each opening its page. What is typed goes in the body of the request,
// never in the address. Left out of the settings and the setup, where nothing of it is wanted.
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "../../../ui/cn.ts";
import { DOT, type Tone } from "../../../ui/tone.ts";

export interface SearchWords {
  label: string;
  placeholder: string;
  people: string;
  cases: string;
  none: string;
  failed: string;
  stage: Record<string, string>;
  caseNumber: string;
}

interface Found {
  people: { id: string; full_name: string; cpf: string | null; funnel_stage: string }[];
  cases: { id: string; number: number; people: string | null; area: string | null }[];
}

const HIDDEN = [/^\/settings(?:\/|$)/u, /^\/configurar(?:\/|$)/u];
const TONE: Record<string, Tone> = { client: "primary", lead: "info", unqualified: "neutral", contact: "neutral" };
const PAUSE = 250;

export function GlobalSearch({ icon, words }: { icon: ReactNode; words: SearchWords }) {
  const pathname = usePathname();
  const listId = useId();
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const query = text.trim();
  const searchable = query.length >= 2 || /\d/u.test(query);
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(false);
    setText("");
  }

  useEffect(() => {
    if (!searchable) return;
    const stop = new AbortController();
    const timer = setTimeout(() => {
      fetch("/api/busca", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query }),
        signal: stop.signal,
        cache: "no-store",
      })
        .then(async (response) => {
          if (!response.ok) throw new Error("search_failed");
          setFound((await response.json()) as Found);
          setFailed(false);
        })
        .catch((error: unknown) => {
          if ((error as { name?: string })?.name === "AbortError") return;
          setFound(null);
          setFailed(true);
        });
    }, PAUSE);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [query, searchable]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (HIDDEN.some((pattern) => pattern.test(pathname))) return null;
  const shown = searchable ? found : null;
  const showing = open && searchable && (shown !== null || failed);
  const empty = shown !== null && shown.people.length === 0 && shown.cases.length === 0;

  return (
    <div ref={box} className="relative w-full max-w-md" onKeyDown={(event) => event.key === "Escape" && setOpen(false)}>
      <label className="sr-only" htmlFor={`${listId}-campo`}>
        {words.label}
      </label>
      <span aria-hidden className="text-text-muted pointer-events-none absolute top-1/2 left-3 flex -translate-y-1/2">
        {icon}
      </span>
      <input
        id={`${listId}-campo`}
        type="search"
        role="combobox"
        aria-autocomplete="list"
        autoComplete="off"
        value={text}
        maxLength={80}
        placeholder={words.placeholder}
        aria-controls={listId}
        aria-expanded={showing}
        onChange={(event) => {
          setText(event.currentTarget.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        className="border-grey-200 bg-background-paper h-10 w-full rounded-md border pr-3 pl-9 text-sm"
      />
      {showing ? (
        <div
          id={listId}
          role="dialog"
          aria-label={words.label}
          className="border-grey-100 bg-background-paper absolute top-full right-0 left-0 z-30 mt-1 flex max-h-[70vh] flex-col gap-1 overflow-y-auto rounded-lg border p-2 shadow-lg"
        >
          {failed ? <p className="text-text-primary m-0 px-2 py-2 text-sm">{words.failed}</p> : null}
          {empty ? <p className="text-text-secondary-dark m-0 px-2 py-2 text-sm">{words.none}</p> : null}
          {shown && shown.people.length > 0 ? (
            <section className="flex flex-col">
              <h2 className="text-text-muted m-0 px-2 pt-1 pb-1 text-xs font-semibold">{words.people}</h2>
              {shown.people.map((person) => (
                <Link
                  key={person.id}
                  href={`/pessoas/${person.id}`}
                  className="text-text-primary hover:bg-grey-25 flex items-center justify-between gap-3 rounded-md px-2 py-2 text-sm no-underline"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden
                      className={cn("size-2 shrink-0 rounded-full", DOT[TONE[person.funnel_stage] ?? "neutral"])}
                    />
                    <span className="truncate font-semibold">{person.full_name}</span>
                  </span>
                  <span className="text-text-muted shrink-0 text-xs">{words.stage[person.funnel_stage] ?? ""}</span>
                </Link>
              ))}
            </section>
          ) : null}
          {shown && shown.cases.length > 0 ? (
            <section className="flex flex-col">
              <h2 className="text-text-muted m-0 px-2 pt-1 pb-1 text-xs font-semibold">{words.cases}</h2>
              {shown.cases.map((row) => (
                <Link
                  key={row.id}
                  href={`/casos/${row.id}`}
                  className="text-text-primary hover:bg-grey-25 flex flex-col gap-0.5 rounded-md px-2 py-2 text-sm no-underline"
                >
                  <span className="font-semibold">{words.caseNumber.replace("{number}", String(row.number))}</span>
                  <span className="text-text-muted truncate text-xs">
                    {[row.people, row.area].filter(Boolean).join(" · ")}
                  </span>
                </Link>
              ))}
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
