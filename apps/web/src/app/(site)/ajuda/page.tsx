// The help (parity SP-007, SP-A04, SP-A14; D13): the operator's published articles by category, as cards, with a
// search over the list already brought (the one island). Static, built again when the operator's command moves the
// tag site:artigos. With no article published yet it says so and is kept out of the index; a list that could not be
// read (only at a build with no database) says it could not read, never that there is nothing.
import { BookOpenTextIcon, CaretRightIcon, MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import {
  BreadcrumbJsonLd,
  ClosingBand,
  pageMetadata,
  readHelpCenter,
  Section,
  SectionHeader,
  siteWords as t,
} from "../../../domains/site/index.ts";
import { HelpSearch } from "../../../domains/site/client.ts";
import { Notice } from "../../../ui/notice.tsx";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const groups = await readHelpCenter();
  return pageMetadata({
    path: "/ajuda",
    title: t("help.meta_title"),
    description: t("help.meta_description"),
    index: (groups?.length ?? 0) > 0,
  });
}

export default async function HelpPage() {
  const groups = await readHelpCenter();
  const searchable = (groups ?? []).flatMap((group) =>
    group.articles.map((article) => ({
      slug: article.slug,
      title: article.title,
      description: article.description,
      group_name: group.name,
    })),
  );
  return (
    <>
      <BreadcrumbJsonLd items={[{ name: t("nav.help"), path: "/ajuda" }]} />
      <Section decor="glow">
        <SectionHeader as="h1" eyebrow={t("help.eyebrow")} title={t("help.title")} subtitle={t("help.subtitle")} />
        {groups === null ? (
          <Notice tone="error" className="mx-auto max-w-xl">
            {t("help.unreadable")}
          </Notice>
        ) : groups.length === 0 ? (
          <div className="border-grey-200 bg-background-paper mx-auto flex max-w-xl flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-12 text-center">
            <span aria-hidden className="text-primary flex">
              <BookOpenTextIcon size={36} />
            </span>
            <h2 className="text-text-primary text-lg font-bold">{t("help.empty_title")}</h2>
            <p className="text-text-secondary-dark text-base">{t("help.empty_line")}</p>
          </div>
        ) : (
          <HelpSearch
            articles={searchable}
            icon={<MagnifyingGlassIcon size={20} />}
            words={{
              label: t("help.search_label"),
              placeholder: t("help.search_placeholder"),
              none: t("help.search_none"),
              found: t("help.search_found", { count: "{count}" }),
              foundOne: t("help.search_found_one"),
            }}
          />
        )}
      </Section>
      {groups && groups.length > 0 ? (
        <Section background="contrast">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {groups.map((group) => (
              <section
                key={group.slug}
                id={group.slug}
                aria-labelledby={`categoria-${group.slug}`}
                className="border-grey-100 bg-background-paper flex flex-col gap-4 rounded-2xl border p-6 shadow-sm md:p-8"
              >
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="bg-primary-tint text-primary flex size-11 shrink-0 items-center justify-center rounded-xl"
                  >
                    <BookOpenTextIcon size={24} />
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <h2
                      id={`categoria-${group.slug}`}
                      className="font-display text-text-primary-dark text-xl font-extrabold"
                    >
                      {group.name}
                    </h2>
                    <p className="text-text-muted text-sm">
                      {group.articles.length === 1
                        ? t("help.count_one")
                        : t("help.count_many", { count: group.articles.length })}
                    </p>
                  </div>
                </div>
                <ul className="flex flex-col">
                  {group.articles.map((article) => (
                    <li key={article.slug} className="border-grey-100 border-b last:border-b-0">
                      <Link
                        href={`/ajuda/${article.slug}`}
                        className="group flex items-center justify-between gap-3 py-3 no-underline"
                      >
                        <span className="text-text-primary group-hover:text-primary-strong font-semibold">
                          {article.title}
                        </span>
                        <CaretRightIcon size={16} aria-hidden className="text-text-muted shrink-0" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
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
