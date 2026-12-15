// A help article (parity SP-007): the operator's text drawn as data, its category over the title, the day it was last
// updated, up to four neighbours of its category and the way back; TechArticle and the trail as structured data. An
// address with no published article answers a real 404. Static: the published ones are built with the site, a new one
// at its first visit, and each again when the operator's command moves the tag site:artigos.
import { CaretRightIcon } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  articleDay,
  ArticleJsonLd,
  ArticleView,
  BreadcrumbJsonLd,
  ClosingBand,
  pageMetadata,
  readArticle,
  readPublishedArticles,
  Section,
  siteWords as t,
} from "../../../../domains/site/index.ts";

export const revalidate = 3600;

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  const published = await readPublishedArticles();
  return published.filter((one) => one.kind === "help").map((one) => ({ slug: one.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = await readArticle("help", slug);
  if (!article) return {};
  return pageMetadata({
    path: `/ajuda/${slug}`,
    title: article.title,
    description: article.description,
    type: "article",
  });
}

export default async function HelpArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = await readArticle("help", slug);
  if (!article) notFound();
  const path = `/ajuda/${slug}`;
  return (
    <>
      <ArticleJsonLd kind="help" article={article} path={path} />
      <BreadcrumbJsonLd
        items={[
          { name: t("nav.help"), path: "/ajuda" },
          { name: article.title, path },
        ]}
      />
      <ArticleView
        back={{ href: "/ajuda", label: t("help.back") }}
        eyebrow={article.group_name ?? t("help.eyebrow")}
        article={article}
        dayLine={t("article.updated", { day: articleDay(article.updated_at) })}
      />
      {article.neighbours.length > 0 ? (
        <Section background="contrast" spacing="compact">
          <div className="mx-auto flex max-w-3xl flex-col gap-5">
            <h2 className="font-display text-text-primary-dark text-xl font-extrabold">{t("help.neighbours")}</h2>
            <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {article.neighbours.map((one) => (
                <li key={one.slug}>
                  <Link
                    href={`/ajuda/${one.slug}`}
                    className="group border-grey-100 bg-background-paper flex h-full items-start justify-between gap-3 rounded-2xl border p-5 no-underline shadow-sm"
                  >
                    <span className="flex flex-col gap-1">
                      <span className="text-text-primary group-hover:text-primary-strong font-semibold">
                        {one.title}
                      </span>
                      <span className="text-text-secondary-dark text-sm">{one.description}</span>
                    </span>
                    <CaretRightIcon size={16} aria-hidden className="text-text-muted mt-1 shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      ) : null}
      <ClosingBand
        title={t("help.more_title")}
        line={t("help.more_line")}
        action={{ href: "/contato", label: t("cta.contact") }}
      />
    </>
  );
}
