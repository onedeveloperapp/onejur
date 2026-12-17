"use client";

// The search at the top of the logged area (parity CA-097): typed, it asks after a short pause and drops the question
// a newer one replaces; people first, then cases, each opening its page. What is typed goes in the body of the request,
// never in the address. Its list opens only with the person in the field: a change that arrives with nobody in it (the
// browser's autofill) is refused, and leaving the field by Tab, a press outside or Escape closes the list. "/" or
// Ctrl+K takes the person to it. On a phone it is a button that opens the field over the page, across its width, so
// what it asks is read whole. Left out of the settings and wherever a setup is on screen, where nothing of it is
// wanted.
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { cn } from "../../../ui/cn.ts";
import { useSetupShown } from "../../../ui/setup-shown.tsx";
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
  /** "Fechar a busca", on a phone. */
  close: string;
}

interface Found {
  people: { id: string; full_name: string; cpf: string | null; funnel_stage: string }[];
  cases: { id: string; number: number; people: string | null; area: string | null }[];
}

const HIDDEN = [/^\/settings(?:\/|$)/u];
const TONE: Record<string, Tone> = { client: "primary", lead: "info", unqualified: "neutral", contact: "neutral" };
const PAUSE = 250;

/** Whether a key was pressed while the person writes somewhere else, where "/" is a letter. */
function typing(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  return Boolean(element?.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"));
}

export function GlobalSearch({
  icon,
  closeIcon,
  words,
}: {
  icon: ReactNode;
  closeIcon: ReactNode;
  words: SearchWords;
}) {
  const pathname = usePathname();
  const { shown: setup } = useSetupShown();
  const listId = useId();
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  // On a phone, the field over the page.
  const [expanded, setExpanded] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  const query = text.trim();
  const searchable = query.length >= 2 || /\d/u.test(query);
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(false);
    setExpanded(false);
    setText("");
  }
  const hidden = setup || HIDDEN.some((pattern) => pattern.test(pathname));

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
      if (box.current && !box.current.contains(event.target as Node)) {
        setOpen(false);
        setExpanded(false);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  // "/" (outside another field) or Ctrl+K takes the person to the search.
  useEffect(() => {
    if (hidden) return;
    const onKey = (event: KeyboardEvent) => {
      const slash = event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !typing(event.target);
      const k = event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey) && !event.altKey;
      if (!slash && !k) return;
      event.preventDefault();
      flushSync(() => setExpanded(true));
      field.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [hidden]);

  if (hidden) return null;
  const shown = searchable ? found : null;
  const showing = open && searchable && (shown !== null || failed);
  const empty = shown !== null && shown.people.length === 0 && shown.cases.length === 0;
  const collapse = () => {
    setOpen(false);
    setExpanded(false);
  };

  return (
    <div
      ref={box}
      className="w-full max-w-md"
      onKeyDown={(event) => {
        if (event.key === "Escape") collapse();
      }}
      // Leaving the search by Tab closes its list; a move inside it (to a result) does not.
      onBlur={(event) => {
        if (!box.current?.contains(event.relatedTarget as Node | null)) collapse();
      }}
    >
      <button
        type="button"
        aria-label={words.label}
        onClick={() => {
          // The field is drawn before it takes the focus, inside the press, so a phone opens its keyboard.
          flushSync(() => setExpanded(true));
          field.current?.focus();
        }}
        className={cn(
          "border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 inline-flex size-11 items-center justify-center rounded-md border md:hidden",
          expanded && "hidden",
        )}
      >
        {icon}
      </button>
      <div
        className={cn(
          expanded
            ? "border-grey-100 bg-background-paper fixed inset-x-0 top-0 z-40 flex items-center gap-2 border-b p-3 shadow-lg"
            : "hidden",
          "md:static md:z-auto md:flex md:border-0 md:bg-transparent md:p-0 md:shadow-none",
        )}
      >
        <div className="relative min-w-0 flex-1">
          <label className="sr-only" htmlFor={`${listId}-campo`}>
            {words.label}
          </label>
          <span
            aria-hidden
            className="text-text-muted pointer-events-none absolute top-1/2 left-3 flex -translate-y-1/2"
          >
            {icon}
          </span>
          <input
            ref={field}
            id={`${listId}-campo`}
            type="search"
            role="combobox"
            aria-autocomplete="list"
            aria-keyshortcuts="/ Control+K"
            autoComplete="off"
            value={text}
            maxLength={80}
            placeholder={words.placeholder}
            aria-controls={listId}
            aria-expanded={showing}
            onChange={(event) => {
              // A change with nobody in the field is the browser filling it: refused, the field stays as it was.
              if (document.activeElement !== event.currentTarget) return;
              setText(event.currentTarget.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            className="border-grey-200 bg-background-paper h-11 w-full rounded-md border pr-3 pl-9 text-base md:text-sm"
          />
          {showing ? (
            <div
              id={listId}
              role="dialog"
              aria-label={words.label}
              // The field keeps the focus while a result is pressed: a browser that does not focus a pressed link
              // would otherwise close the list before the press lands.
              onMouseDown={(event) => event.preventDefault()}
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
        {expanded ? (
          <button
            type="button"
            aria-label={words.close}
            onClick={collapse}
            className="text-text-primary hover:bg-grey-25 inline-flex size-11 shrink-0 items-center justify-center rounded-md md:hidden"
          >
            {closeIcon}
          </button>
        ) : null}
      </div>
    </div>
  );
}
