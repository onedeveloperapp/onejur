"use server";

// The acts of the Site (parity MK-055 to MK-061): "Montar o site", a page's head, hidden or rewritten, the publication
// and taking it down, an article asked, decided, given to another lawyer or withdrawn, a subject set aside, the firm's
// own domain, and a site read now, each through the marketing domain's commands, which the database checks again. The
// page and the home read again after one, and the live mark `site` moves the others' screens.
import { revalidatePath } from "next/cache";
import {
  askSiteArticle,
  askSiteDiagnosis,
  askSitePageRewrite,
  decideSiteArticle,
  dismissSiteTopic,
  publishSite,
  removeSiteDomain,
  saveSitePageHead,
  setSiteArticleAuthor,
  setSiteDomain,
  setSitePageHidden,
  startSite,
  takeDownSite,
  withdrawSiteArticle,
} from "../../../../../domains/marketing/index.ts";

type Settled = { code: string | null };

function settled(result: { ok: true } | { ok: false; code: string }): Settled {
  if (!result.ok) return { code: result.code };
  revalidatePath("/marketing/site");
  revalidatePath("/inicio");
  return { code: null };
}

export async function startSiteAction(input: {
  note: string | null;
  currentUrl: string | null;
  currentFrom: "profile" | "email" | "person" | null;
}): Promise<Settled> {
  return settled(await startSite(input));
}

export async function savePageHeadAction(page: string, title: string, description: string): Promise<Settled> {
  return settled(await saveSitePageHead({ page, title, description }));
}

export async function setPageHiddenAction(page: string, hidden: boolean): Promise<Settled> {
  return settled(await setSitePageHidden({ page, hidden }));
}

export async function rewritePageAction(page: string, block: string | null, request: string): Promise<Settled> {
  return settled(await askSitePageRewrite({ page, block, request }));
}

export async function publishSiteAction(): Promise<Settled> {
  return settled(await publishSite({}));
}

export async function takeDownSiteAction(): Promise<Settled> {
  return settled(await takeDownSite({}));
}

export async function askArticleAction(area: string, topic: string, author: string): Promise<Settled> {
  return settled(await askSiteArticle({ area, topic, author }));
}

export async function dismissTopicAction(area: string, topic: string): Promise<Settled> {
  return settled(await dismissSiteTopic({ area, topic }));
}

export async function decideArticleAction(
  article: string,
  approve: boolean,
  hash: string,
  note: string | null,
): Promise<Settled> {
  return settled(await decideSiteArticle({ article, approve, hash, note }));
}

export async function withdrawArticleAction(article: string): Promise<Settled> {
  return settled(await withdrawSiteArticle({ article }));
}

export async function articleAuthorAction(article: string, author: string): Promise<Settled> {
  return settled(await setSiteArticleAuthor({ article, author }));
}

export async function setDomainAction(host: string): Promise<Settled> {
  return settled(await setSiteDomain({ host }));
}

export async function removeDomainAction(): Promise<Settled> {
  return settled(await removeSiteDomain({}));
}

export async function askDiagnosisAction(url: string | null): Promise<Settled> {
  return settled(await askSiteDiagnosis({ url }));
}
