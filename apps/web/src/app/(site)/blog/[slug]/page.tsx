// A post of the blog (parity SP-008): the operator's text drawn as data, the day it was published (and last updated,
// when later), the author and the tags, the way back; BlogPosting and the trail as structured data. No comments (D13).
// An address with no published post answers a real 404. Static: the published ones are built with the site, a new one
// at its first visit, and each again when the operator's command moves the tag site:artigos.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  articleDay,
  ArticleJsonLd,
  ArticleView,
  BreadcrumbJsonLd,
  ClosingBand,
  pageMetadata,
  primaryAction,
  readArticle,
  readPublishedArticles,
  readSiteFrame,
  siteWords as t,
  TagList,
} from "../../../../domains/site/index.ts";

export const revalidate = 3600;

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  const published = await readPublishedArticles();
  return published.filter((one) => one.kind === "blog").map((one) => ({ slug: one.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await readArticle("blog", slug);
  if (!post) return {};
  return pageMetadata({ path: `/blog/${slug}`, title: post.title, description: post.description, type: "article" });
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [post, frame] = await Promise.all([readArticle("blog", slug), readSiteFrame()]);
  if (!post) notFound();
  const path = `/blog/${slug}`;
  const published = articleDay(post.published_at);
  const updated = articleDay(post.updated_at);
  return (
    <>
      <ArticleJsonLd kind="blog" article={post} path={path} />
      <BreadcrumbJsonLd
        items={[
          { name: t("nav.blog"), path: "/blog" },
          { name: post.title, path },
        ]}
      />
      <ArticleView
        back={{ href: "/blog", label: t("blog.back") }}
        eyebrow={t("blog.eyebrow")}
        article={post}
        dayLine={[
          t("article.published", { day: published }),
          updated === published ? null : t("article.updated", { day: updated }),
          post.author ? t("article.by", { author: post.author }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        aside={<TagList tags={post.tags} label={t("blog.tags")} />}
      />
      <ClosingBand title={t("blog.more_title")} line={t("blog.more_line")} action={primaryAction(frame)} />
    </>
  );
}
