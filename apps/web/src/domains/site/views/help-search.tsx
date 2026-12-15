"use client";

// The help's search (parity SP-007): over the published articles the page already brought, with no request, at most
// eight results under the box while something is typed; the categories below stay where they are. The icon and the
// words come from the server: this island carries no catalog and no icon code.
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { searchHelp } from "../articles.ts";

export interface SearchableArticle {
  slug: string;
  title: string;
  description: string;
  group_name: string | null;
}

export function HelpSearch({
  articles,
  icon,
  words,
}: {
  articles: readonly SearchableArticle[];
  icon: ReactNode;
  words: { label: string; placeholder: string; none: string; found: string; foundOne: string };
}) {
  const [query, setQuery] = useState("");
  const id = useId();
  const results = searchHelp(articles, query);
  const typed = query.trim() !== "";
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
      <label htmlFor={id} className="sr-only">
        {words.label}
      </label>
      <div className="border-grey-200 bg-background-paper focus-within:border-primary flex h-12 items-center gap-2.5 rounded-lg border px-4 shadow-sm">
        <span aria-hidden className="text-text-muted flex shrink-0">
          {icon}
        </span>
        <input
          id={id}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={words.placeholder}
          autoComplete="off"
          className="text-text-primary h-full min-w-0 flex-1 bg-transparent text-base outline-none"
        />
      </div>
      <p role="status" className="sr-only">
        {typed
          ? results.length === 1
            ? words.foundOne
            : words.found.replace("{count}", String(results.length))
          : null}
      </p>
      {typed ? (
        <div className="border-grey-100 bg-background-paper flex flex-col overflow-hidden rounded-lg border">
          {results.length === 0 ? (
            <p className="text-text-secondary-dark px-4 py-3 text-sm">{words.none}</p>
          ) : (
            results.map((article) => (
              <Link
                key={article.slug}
                href={`/ajuda/${article.slug}`}
                className="hover:bg-primary-tint border-grey-100 flex flex-col gap-0.5 border-b px-4 py-3 no-underline last:border-b-0"
              >
                <span className="text-text-primary font-semibold">{article.title}</span>
                <span className="text-text-secondary-dark text-sm">
                  {[article.group_name, article.description].filter(Boolean).join(" · ")}
                </span>
              </Link>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
