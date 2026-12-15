"use server";

// The operator writes, publishes, orders and deletes the help's and the blog's articles (parity SP-028, SP-029; D13).
// The domain's commands move the site's tag once an act changed what the site shows; the console reads again here.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  deleteArticle,
  deleteArticleGroup,
  moveArticle,
  moveArticleGroup,
  publishArticle,
  saveArticle,
  saveArticleGroup,
  tagsOf,
} from "../../../../domains/site/index.ts";
import { type ArticleFormState } from "../../../../domains/site/client.console.ts";

const CONSOLE = "/admin/artigos";

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Saves an article and, when asked, publishes it. A new one opens in its own form once saved, so a second click
 * writes it again instead of making another; a publication refused there is said at its field.
 */
export async function saveArticleAction(_previous: ArticleFormState, form: FormData): Promise<ArticleFormState> {
  const id = text(form, "article") || null;
  const kind = text(form, "kind");
  const body = form.get("body");
  const saved = await saveArticle({
    article: id,
    kind,
    slug: text(form, "slug"),
    title: text(form, "title"),
    description: text(form, "description"),
    body: typeof body === "string" ? body : "",
    group: kind === "help" ? text(form, "group") || null : null,
    author: text(form, "author"),
    tags: tagsOf(text(form, "tags")),
  });
  if (!saved.ok) return { code: saved.code, outcome: null };
  let state: ArticleFormState = { code: null, outcome: saved.data.changed ? "saved" : "unchanged" };
  if (form.get("publish") === "1") {
    const published = await publishArticle({ article: saved.data.id, publish: true });
    state = published.ok ? { code: null, outcome: "published" } : { code: published.code, outcome: state.outcome };
  }
  revalidatePath(CONSOLE);
  if (!id) {
    const refused = state.code ? `&recusa=${encodeURIComponent(state.code)}` : "";
    redirect(`${CONSOLE}?artigo=${saved.data.id}&feito=${state.outcome ?? "saved"}${refused}`);
  }
  return state;
}

export async function publishArticleAction(article: string, publish: boolean): Promise<{ code: string | null }> {
  const done = await publishArticle({ article, publish });
  if (!done.ok) return { code: done.code };
  revalidatePath(CONSOLE);
  return { code: null };
}

export async function deleteArticleAction(article: string): Promise<{ code: string | null }> {
  const done = await deleteArticle({ article });
  if (!done.ok) return { code: done.code };
  revalidatePath(CONSOLE);
  return { code: null };
}

export async function moveArticleAction(article: string, step: -1 | 1): Promise<{ code: string | null }> {
  const done = await moveArticle({ article, step });
  if (!done.ok) return { code: done.code };
  revalidatePath(CONSOLE);
  return { code: null };
}

/** Creates a category (then back to the list, where it waits for its first article) or renames one. */
export async function saveGroupAction(
  _previous: { code: string | null; saved: boolean },
  form: FormData,
): Promise<{ code: string | null; saved: boolean }> {
  const id = text(form, "group") || null;
  const saved = await saveArticleGroup({ group: id, slug: text(form, "slug"), name: text(form, "name") });
  if (!saved.ok) return { code: saved.code, saved: false };
  revalidatePath(CONSOLE);
  if (!id) redirect(`${CONSOLE}#categoria-${saved.data.id}`);
  return { code: null, saved: true };
}

export async function deleteGroupAction(group: string): Promise<{ code: string | null }> {
  const done = await deleteArticleGroup({ group });
  if (!done.ok) return { code: done.code };
  revalidatePath(CONSOLE);
  return { code: null };
}

export async function moveGroupAction(group: string, step: -1 | 1): Promise<{ code: string | null }> {
  const done = await moveArticleGroup({ group, step });
  if (!done.ok) return { code: done.code };
  revalidatePath(CONSOLE);
  return { code: null };
}
