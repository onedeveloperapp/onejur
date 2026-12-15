// Artigos, the operator's console of the help and the blog (parity SP-028, SP-029, SP-A14; D13): the help's categories
// in their order, each with its articles, and the blog's posts, newest first, drafts and published; the form that writes
// one (?artigo=, ?novo=ajuda|blog) or a category (?categoria=); publishing, taking off, ordering and deleting, each
// confirmed. What is published reaches the site by the tag site:artigos; the help's and the blog's links show on the
// site with the first article of each.
import {
  ArrowDownIcon,
  ArrowUpIcon,
  DotsThreeIcon,
  FolderSimpleIcon,
  LifebuoyIcon,
  NewspaperIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { LOCALE } from "@onejur/content";
import { operatorRefusals, operatorWords as t } from "../../../../domains/operador/index.ts";
import {
  readArticlesConsole,
  type ArticleKind,
  type ConsoleArticle,
  type ConsoleGroup,
} from "../../../../domains/site/index.ts";
import {
  ArticleForm,
  GroupForm,
  type ArticleFormState,
  type ArticleFormValues,
} from "../../../../domains/site/client.console.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ActsMenu, type MenuAct, type MenuLink } from "../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import {
  deleteArticleAction,
  deleteGroupAction,
  moveArticleAction,
  moveGroupAction,
  publishArticleAction,
  saveArticleAction,
  saveGroupAction,
} from "./actions.ts";
import { MoveButtons } from "./move-buttons.tsx";

export const metadata = { title: t("articles.title") };

const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", dateStyle: "short" });
const CONSOLE = "/admin/artigos";
const PATH: Record<ArticleKind, string> = { help: "/ajuda/", blog: "/blog/" };

const CODES = [
  "article_kind_invalid",
  "article_slug_invalid",
  "article_slug_taken",
  "article_slug_locked",
  "article_title_invalid",
  "article_description_invalid",
  "article_body_invalid",
  "article_body_empty",
  "article_group_required",
  "article_group_not_found",
  "article_author_invalid",
  "article_tags_invalid",
  "article_not_found",
  "article_group_slug_invalid",
  "article_group_slug_taken",
  "article_group_name_invalid",
  "article_group_not_empty",
] as const;

const actsWords = () => ({
  back: t("articles.back"),
  confirm: t("articles.confirm"),
  save: t("articles.save"),
  working: t("articles.working"),
  failed: t("error.failed"),
  errors: operatorRefusals([...CODES]),
});

const moveWords = () => ({
  up: t("articles.move_up"),
  down: t("articles.move_down"),
  failed: t("error.failed"),
  errors: operatorRefusals([...CODES]),
});

const ARROWS = { up: <ArrowUpIcon size={16} aria-hidden />, down: <ArrowDownIcon size={16} aria-hidden /> };

function articlesCount(n: number): string {
  return n === 1 ? t("articles.count_one") : t("articles.count_many", { count: n });
}

function publishedCount(n: number): string | null {
  if (n === 0) return null;
  return n === 1 ? t("articles.published_one") : t("articles.published_many", { count: n });
}

/** Where an article stands: published, a draft, or a draft with no text yet (which cannot be published). */
function standing(article: ConsoleArticle) {
  if (article.state === "published") return <Chip tone="success">{t("articles.state_published")}</Chip>;
  return (
    <Chip tone={article.empty ? "warning" : "neutral"}>
      {t(article.empty ? "articles.state_empty" : "articles.state_draft")}
    </Chip>
  );
}

function ArticleRow({ article, first, last }: { article: ConsoleArticle; first: boolean; last: boolean }) {
  const published = article.state === "published";
  const acts: (MenuAct | MenuLink)[] = [
    { key: `write-${article.id}`, label: t("articles.write"), href: `${CONSOLE}?artigo=${article.id}` },
  ];
  if (published) {
    acts.push({ key: `see-${article.id}`, label: t("articles.see"), href: `${PATH[article.kind]}${article.slug}` });
    acts.push({
      key: `unpublish-${article.id}`,
      label: t("articles.unpublish"),
      title: t("articles.unpublish_title"),
      line: t("articles.unpublish_line"),
      confirm: t("articles.unpublish"),
      run: publishArticleAction.bind(null, article.id, false),
    });
  } else if (article.empty === false) {
    acts.push({
      key: `publish-${article.id}`,
      label: t("articles.publish"),
      title: t("articles.publish_title"),
      line: t(article.kind === "help" ? "articles.publish_line_help" : "articles.publish_line_blog"),
      confirm: t("articles.publish"),
      run: publishArticleAction.bind(null, article.id, true),
    });
  }
  acts.push({
    key: `delete-${article.id}`,
    label: t("articles.delete"),
    title: t("articles.delete_title", { title: article.title }),
    line: t(published ? "articles.delete_line_published" : "articles.delete_line"),
    confirm: t("articles.delete"),
    run: deleteArticleAction.bind(null, article.id),
  });
  const line = [
    `${PATH[article.kind]}${article.slug}`,
    article.kind === "blog" && article.author ? article.author : null,
    published && article.published_at
      ? t("articles.published_on", { day: DAY.format(new Date(article.published_at)) })
      : t("articles.updated_on", { day: DAY.format(new Date(article.updated_at)) }),
  ].filter(Boolean);
  return (
    <li className="border-grey-100 flex flex-wrap items-center gap-x-4 gap-y-2 border-t py-3 first:border-t-0">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`${CONSOLE}?artigo=${article.id}`} className="text-text-primary font-semibold">
            {article.title}
          </Link>
          {standing(article)}
        </div>
        <p className="text-text-muted text-sm break-words">{line.join(" · ")}</p>
      </div>
      <div className="flex items-center gap-1">
        {article.kind === "help" ? (
          <MoveButtons
            first={first}
            last={last}
            icons={ARROWS}
            words={moveWords()}
            run={moveArticleAction.bind(null, article.id)}
          />
        ) : null}
        <ActsMenu
          label={t("articles.acts")}
          icon={<DotsThreeIcon size={22} aria-hidden />}
          acts={acts}
          words={actsWords()}
        />
      </div>
    </li>
  );
}

function GroupBlock({
  group,
  articles,
  first,
  last,
}: {
  group: ConsoleGroup;
  articles: readonly ConsoleArticle[];
  first: boolean;
  last: boolean;
}) {
  const acts: (MenuAct | MenuLink)[] = [
    { key: `rename-${group.id}`, label: t("articles.group_rename"), href: `${CONSOLE}?categoria=${group.id}` },
    { key: `new-in-${group.id}`, label: t("articles.new_here"), href: `${CONSOLE}?novo=ajuda&em=${group.id}` },
  ];
  if (articles.length === 0) {
    acts.push({
      key: `delete-group-${group.id}`,
      label: t("articles.group_delete"),
      title: t("articles.group_delete_title", { name: group.name }),
      line: t("articles.group_delete_line"),
      confirm: t("articles.group_delete"),
      run: deleteGroupAction.bind(null, group.id),
    });
  }
  return (
    <section id={`categoria-${group.id}`} className="border-grey-100 flex flex-col gap-1 rounded-lg border p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span aria-hidden className="text-primary flex">
            <FolderSimpleIcon size={20} />
          </span>
          <h3 className="text-text-primary text-base font-bold">{group.name}</h3>
          <span className="text-text-muted text-sm">
            {[articlesCount(group.articles), publishedCount(group.published)].filter(Boolean).join(" · ")}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <MoveButtons
            first={first}
            last={last}
            icons={ARROWS}
            words={moveWords()}
            run={moveGroupAction.bind(null, group.id)}
          />
          <ActsMenu
            label={t("articles.acts")}
            icon={<DotsThreeIcon size={22} aria-hidden />}
            acts={acts}
            words={actsWords()}
          />
        </div>
      </div>
      {articles.length === 0 ? (
        <p className="text-text-muted text-sm">
          {t("articles.group_empty")}{" "}
          <Link href={`${CONSOLE}?novo=ajuda&em=${group.id}`} className="font-semibold">
            {t("articles.new_here")}
          </Link>
        </p>
      ) : (
        <ul className="flex flex-col">
          {articles.map((article, index) => (
            <ArticleRow key={article.id} article={article} first={index === 0} last={index === articles.length - 1} />
          ))}
        </ul>
      )}
    </section>
  );
}

function formWords(published: boolean) {
  return {
    title: t("articles.field_title"),
    slug: t("articles.field_slug"),
    slugHint: t("articles.field_slug_hint", { path: "{path}" }),
    slugLocked: t("articles.field_slug_locked"),
    description: t("articles.field_description"),
    descriptionHint: t("articles.field_description_hint", { count: "{count}", max: "{max}" }),
    body: t("articles.field_body"),
    bodyHint: t("articles.field_body_hint"),
    write: t("articles.tab_write"),
    preview: t("articles.tab_preview"),
    previewEmpty: t("articles.preview_empty"),
    group: t("articles.field_group"),
    groupPlaceholder: t("articles.field_group_placeholder"),
    author: t("articles.field_author"),
    authorHint: t("articles.field_author_hint"),
    tags: t("articles.field_tags"),
    tagsHint: t("articles.field_tags_hint"),
    save: published ? t("articles.save_published") : t("articles.save_draft"),
    saveAndPublish: t("articles.save_and_publish"),
    saving: t("articles.saving"),
    outcomes: {
      saved: published ? t("articles.saved_published") : t("articles.saved_draft"),
      published: t("articles.published_done"),
      unchanged: t("articles.unchanged"),
    },
    failed: t("error.failed"),
    errors: operatorRefusals([...CODES]),
  };
}

const OUTCOMES = new Set(["saved", "published", "unchanged"]);

export default async function ArticlesConsolePage({
  searchParams,
}: {
  searchParams: Promise<{
    artigo?: string;
    novo?: string;
    em?: string;
    categoria?: string;
    feito?: string;
    recusa?: string;
  }>;
}) {
  const query = await searchParams;
  const claims = await currentClaims();
  const read = claims ? await readArticlesConsole(claims, query.artigo ?? null).catch(() => null) : null;
  const header = <PageHeader title={t("articles.title")} hint={t("articles.hint")} />;
  if (!read?.console) {
    return (
      <>
        {header}
        <CardFailed what={t("articles.what")} />
      </>
    );
  }
  const { groups, articles } = read.console;
  const help = articles.filter((article) => article.kind === "help");
  const blog = articles.filter((article) => article.kind === "blog");
  // A help article whose category is gone (never by this console, which keeps a category with articles) stays in sight.
  const lost = help.filter((article) => !groups.some((one) => one.id === article.group_id));
  const groupOptions = groups.map((group) => ({ value: group.id, label: group.name }));

  // What is being written: an article chosen, a new one of a kind, or a category.
  const chosen = read.article;
  const fresh: ArticleKind | null = query.novo === "ajuda" ? "help" : query.novo === "blog" ? "blog" : null;
  const writing: ArticleFormValues | null = chosen
    ? {
        id: chosen.id,
        kind: chosen.kind,
        slug: chosen.slug,
        title: chosen.title,
        description: chosen.description,
        body: chosen.body,
        group: chosen.group_id ?? "",
        author: chosen.author ?? "",
        tags: chosen.tags.join(", "),
        published: chosen.state === "published",
      }
    : fresh && (fresh === "blog" || groups.length > 0)
      ? {
          id: null,
          kind: fresh,
          slug: "",
          title: "",
          description: "",
          body: "",
          group: groups.some((group) => group.id === query.em) ? (query.em ?? "") : "",
          author: "",
          tags: "",
          published: false,
        }
      : null;
  const initial: ArticleFormState | undefined =
    chosen && query.feito && OUTCOMES.has(query.feito)
      ? { code: query.recusa ?? null, outcome: query.feito as ArticleFormState["outcome"] }
      : undefined;
  const group = query.categoria === "nova" ? null : (groups.find((one) => one.id === query.categoria) ?? undefined);

  return (
    <>
      {header}
      {writing ? (
        <Card id="escrever">
          <CardTitle
            icon={
              writing.kind === "help" ? <LifebuoyIcon size={22} aria-hidden /> : <NewspaperIcon size={22} aria-hidden />
            }
            aside={
              <Link href={CONSOLE} className="text-primary text-sm font-semibold">
                {t("articles.close")}
              </Link>
            }
          >
            {writing.id
              ? t("articles.edit_title")
              : t(writing.kind === "help" ? "articles.new_help_title" : "articles.new_blog_title")}
          </CardTitle>
          <ArticleForm
            key={writing.id ?? `novo-${writing.kind}`}
            values={writing}
            groups={groupOptions}
            words={formWords(writing.published)}
            save={saveArticleAction}
            initial={initial}
          />
        </Card>
      ) : null}
      {group !== undefined ? (
        <Card id="categoria">
          <CardTitle
            icon={<FolderSimpleIcon size={22} aria-hidden />}
            aside={
              <Link href={CONSOLE} className="text-primary text-sm font-semibold">
                {t("articles.close")}
              </Link>
            }
          >
            {group ? t("articles.group_edit_title") : t("articles.group_new_title")}
          </CardTitle>
          <GroupForm
            key={group?.id ?? "nova"}
            values={{ id: group?.id ?? null, name: group?.name ?? "", slug: group?.slug ?? "" }}
            words={{
              name: t("articles.group_field_name"),
              slug: t("articles.group_field_slug"),
              slugHint: t("articles.group_field_slug_hint"),
              save: group ? t("articles.group_save") : t("articles.group_create"),
              saving: t("articles.saving"),
              saved: t("articles.group_saved"),
              failed: t("error.failed"),
              errors: operatorRefusals([...CODES]),
            }}
            save={saveGroupAction}
          />
        </Card>
      ) : null}
      <Card id="ajuda">
        <CardTitle
          icon={<LifebuoyIcon size={22} aria-hidden />}
          aside={
            <span className="flex flex-wrap gap-2">
              <ButtonLink href={`${CONSOLE}?categoria=nova#categoria`} variant="outline" size="sm">
                {t("articles.group_new")}
              </ButtonLink>
              {groups.length > 0 ? (
                <ButtonLink href={`${CONSOLE}?novo=ajuda#escrever`} size="sm">
                  {t("articles.new_help")}
                </ButtonLink>
              ) : null}
            </span>
          }
        >
          {t("articles.help_title")}
        </CardTitle>
        <p className="text-text-muted text-sm">
          {help.some((article) => article.state === "published") ? t("articles.help_live") : t("articles.help_hidden")}
        </p>
        {groups.length === 0 ? (
          <EmptyState
            icon={<LifebuoyIcon size={32} aria-hidden />}
            title={t("articles.help_empty")}
            line={t("articles.help_empty_line")}
            action={
              <ButtonLink href={`${CONSOLE}?categoria=nova#categoria`} variant="outline" size="sm">
                {t("articles.group_first")}
              </ButtonLink>
            }
          />
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map((one, index) => (
              <GroupBlock
                key={one.id}
                group={one}
                articles={help.filter((article) => article.group_id === one.id)}
                first={index === 0}
                last={index === groups.length - 1}
              />
            ))}
          </div>
        )}
        {lost.length > 0 ? (
          <section className="border-grey-100 flex flex-col gap-1 rounded-lg border p-4">
            <h3 className="text-text-primary text-base font-bold">{t("articles.no_group")}</h3>
            <p className="text-text-muted text-sm">{t("articles.no_group_line")}</p>
            <ul className="flex flex-col">
              {lost.map((article) => (
                <ArticleRow key={article.id} article={article} first last />
              ))}
            </ul>
          </section>
        ) : null}
      </Card>
      <Card id="blog">
        <CardTitle
          icon={<NewspaperIcon size={22} aria-hidden />}
          aside={
            <ButtonLink href={`${CONSOLE}?novo=blog#escrever`} size="sm">
              {t("articles.new_blog")}
            </ButtonLink>
          }
        >
          {t("articles.blog_title")}
        </CardTitle>
        <p className="text-text-muted text-sm">
          {blog.some((article) => article.state === "published") ? t("articles.blog_live") : t("articles.blog_hidden")}
        </p>
        {blog.length === 0 ? (
          <EmptyState
            icon={<NewspaperIcon size={32} aria-hidden />}
            title={t("articles.blog_empty")}
            line={t("articles.blog_empty_line")}
          />
        ) : (
          <ul className="flex flex-col">
            {blog.map((article, index) => (
              <ArticleRow key={article.id} article={article} first={index === 0} last={index === blog.length - 1} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
