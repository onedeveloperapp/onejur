// The blog (parity SP-008, SP-A04, SP-A14; D13): the operator's 50 newest posts, the newest across the top, each with
// its day, author and tags; no cover (a picture of any host would be drawn raw: the posts go without one) and no
// comments. Static, built again when the operator's command moves the tag site:artigos. With no post published yet it
// says so and is kept out of the index; a list that could not be read says it could not read, never that there is none.
import { NewspaperIcon } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import {
  articleDay,
  BreadcrumbJsonLd,
  ClosingBand,
  pageMetadata,
  primaryAction,
  readBlog,
  readSiteFrame,
  Section,
  SectionHeader,
  siteWords as t,
  TagList,
} from "../../../domains/site/index.ts";
import { cn } from "../../../ui/cn.ts";
import { Notice } from "../../../ui/notice.tsx";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const posts = await readBlog();
  return pageMetadata({
    path: "/blog",
    title: t("blog.meta_title"),
    description: t("blog.meta_description"),
    index: (posts?.length ?? 0) > 0,
  });
}

export default async function BlogPage() {
  const [posts, frame] = await Promise.all([readBlog(), readSiteFrame()]);
  return (
    <>
      <BreadcrumbJsonLd items={[{ name: t("nav.blog"), path: "/blog" }]} />
      <Section decor="glow">
        <SectionHeader as="h1" eyebrow={t("blog.eyebrow")} title={t("blog.title")} subtitle={t("blog.subtitle")} />
        {posts === null ? (
          <Notice tone="error" className="mx-auto max-w-xl">
            {t("blog.unreadable")}
          </Notice>
        ) : posts.length === 0 ? (
          <div className="border-grey-200 bg-background-paper mx-auto flex max-w-xl flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-12 text-center">
            <span aria-hidden className="text-primary flex">
              <NewspaperIcon size={36} />
            </span>
            <h2 className="text-text-primary text-lg font-bold">{t("blog.empty_title")}</h2>
            <p className="text-text-secondary-dark text-base">{t("blog.empty_line")}</p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {posts.map((post, index) => {
              const latest = index === 0;
              return (
                <li key={post.slug} className={cn(latest && "md:col-span-2")}>
                  <article
                    className={cn(
                      "group border-grey-100 bg-background-paper relative flex h-full flex-col gap-3 rounded-2xl border p-6 shadow-sm md:p-8",
                      latest && "border-t-primary border-t-4",
                    )}
                  >
                    <p className="text-text-muted text-sm">
                      {[
                        latest ? t("blog.latest") : null,
                        articleDay(post.published_at),
                        post.author ? t("article.by", { author: post.author }) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <h2
                      className={cn(
                        "font-display text-text-primary-dark",
                        latest ? "text-display-md font-extrabold" : "text-xl font-extrabold",
                      )}
                    >
                      {/* The whole card opens the post: the link stretches over it. */}
                      <Link
                        href={`/blog/${post.slug}`}
                        className="text-text-primary-dark group-hover:text-primary-strong no-underline after:absolute after:inset-0 after:rounded-2xl"
                      >
                        {post.title}
                      </Link>
                    </h2>
                    <p className={cn("text-text-secondary-dark", latest ? "max-w-3xl text-lg" : "text-base")}>
                      {post.description}
                    </p>
                    <TagList tags={post.tags} label={t("blog.tags")} />
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
      <ClosingBand title={t("blog.more_title")} line={t("blog.more_line")} action={primaryAction(frame)} />
    </>
  );
}
