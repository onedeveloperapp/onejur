// The parts the help's and the blog's pages share (parity SP-007, SP-008): the head of an article (the way back, the
// title as the page's one h1, its description and its day), its text drawn from the operator's Markdown as data (never
// as HTML), its structured data, and the band that closes the page with the site's main action. Server components.
import { BRAND } from "@onejur/content";
import { CaretLeftIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink } from "../../../ui/button.tsx";
import { Prose } from "../../../ui/prose.tsx";
import type { PublicArticle } from "../articles.ts";
import { JsonLd } from "./json-ld.tsx";
import { Section, SectionHeader } from "./layout.tsx";
import { absoluteUrl, SITE_URL } from "./seo.ts";

/** TechArticle for the help, BlogPosting for the blog, with its days, its author or the company, and its address. */
export function ArticleJsonLd({
  kind,
  article,
  path,
}: {
  kind: "help" | "blog";
  article: PublicArticle;
  path: string;
}) {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": kind === "help" ? "TechArticle" : "BlogPosting",
        headline: article.title,
        description: article.description,
        datePublished: article.published_at,
        dateModified: article.updated_at,
        inLanguage: "pt-BR",
        mainEntityOfPage: absoluteUrl(path),
        ...(article.tags.length > 0 ? { keywords: article.tags.join(", ") } : {}),
        author: article.author
          ? { "@type": "Person", name: article.author }
          : { "@type": "Organization", name: BRAND.name, url: SITE_URL },
        publisher: { "@id": `${SITE_URL}#organization` },
      }}
    />
  );
}

/** The article whole: the way back, its category or kind over the title, its description, its day, then its text. */
export function ArticleView({
  back,
  eyebrow,
  article,
  dayLine,
  aside,
}: {
  back: { href: string; label: string };
  eyebrow: string;
  article: PublicArticle;
  dayLine: string;
  /** What goes under the day (the post's tags). */
  aside?: ReactNode;
}) {
  return (
    <Section decor="glow" spacing="compact">
      <article className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <Link
          href={back.href}
          className="text-text-secondary-dark hover:text-primary-strong inline-flex items-center gap-1.5 self-start text-sm font-semibold no-underline"
        >
          <CaretLeftIcon size={16} aria-hidden />
          {back.label}
        </Link>
        <SectionHeader
          as="h1"
          align="start"
          eyebrow={eyebrow}
          title={article.title}
          subtitle={article.description}
          className="mb-0 md:mb-0"
        />
        <div className="border-grey-100 flex flex-col gap-3 border-b pb-6">
          <p className="text-text-muted text-sm">{dayLine}</p>
          {aside}
        </div>
        <Prose text={article.body} className="text-base leading-7 [&_a]:font-semibold [&_a]:underline" />
      </article>
    </Section>
  );
}

/** The band that closes a page of the help or the blog: a question, one line and the site's main action. */
export function ClosingBand({
  title,
  line,
  action,
}: {
  title: string;
  line: string;
  action: { href: string; label: string };
}) {
  return (
    <Section background="primary-soft" spacing="compact">
      <div className="mx-auto flex max-w-3xl flex-col items-start gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1.5">
          <h2 className="font-display text-text-primary-dark text-xl font-extrabold">{title}</h2>
          <p className="text-text-secondary-dark text-base">{line}</p>
        </div>
        <ButtonLink href={action.href} className="shrink-0">
          {action.label}
        </ButtonLink>
      </div>
    </Section>
  );
}

/** The tags of a post, as quiet chips; none drawn when it has none. */
export function TagList({ tags, label }: { tags: readonly string[]; label: string }) {
  if (tags.length === 0) return null;
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {tags.map((tag) => (
        <li key={tag} className="bg-primary-tint text-text-primary rounded-full px-3 py-1 text-xs font-semibold">
          {tag}
        </li>
      ))}
    </ul>
  );
}
