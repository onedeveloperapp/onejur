// A legal text of OneJur in force (parity SP-006, SP-A02, SP-A03; OP-024, ID-067): /legal/termos, /legal/privacidade,
// /legal/cookies, each with its own description. Exactly the text a person accepts, with its version and day; until
// the company publishes it (D9), "ainda não publicado"; a read that failed says it could not read, in other words. Static:
// read at the build and when the operator publishes a version (tag site:termos).
import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { notFound } from "next/navigation";
import { identityDay, identityWords as t, readLegalText } from "../../../../domains/identidade/index.ts";
import {
  BreadcrumbJsonLd,
  building,
  CACHE_EPOCH,
  pageMetadata,
  Section,
  SectionHeader,
  siteWords,
} from "../../../../domains/site/index.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { Prose } from "../../../../ui/prose.tsx";

const TERMS = ["termos", "privacidade", "cookies"] as const;
type Term = (typeof TERMS)[number];
const isTerm = (key: string): key is Term => (TERMS as readonly string[]).includes(key);

const DESCRIPTION: Record<Term, Parameters<typeof siteWords>[0]> = {
  termos: "legal.terms_description",
  privacidade: "legal.privacy_description",
  cookies: "legal.cookies_description",
};
const TITLE: Record<Term, Parameters<typeof siteWords>[0]> = {
  termos: "footer.terms",
  privacidade: "footer.privacy",
  cookies: "footer.cookies",
};

export const dynamicParams = false;
export function generateStaticParams() {
  return TERMS.map((termo) => ({ termo }));
}

const legal = (key: Term) =>
  unstable_cache(() => readLegalText(key), ["legal-text", key, CACHE_EPOCH], {
    tags: ["site:termos"],
    revalidate: 3600,
  })();

export async function generateMetadata({ params }: { params: Promise<{ termo: string }> }): Promise<Metadata> {
  const { termo } = await params;
  if (!isTerm(termo)) return {};
  return pageMetadata({
    path: `/legal/${termo}`,
    title: siteWords(TITLE[termo]),
    description: siteWords(DESCRIPTION[termo]),
  });
}

export default async function LegalPage({ params }: { params: Promise<{ termo: string }> }) {
  const { termo } = await params;
  if (!isTerm(termo)) notFound();
  let text: Awaited<ReturnType<typeof readLegalText>> | undefined;
  try {
    text = await legal(termo);
  } catch (error) {
    if (!building()) throw error;
    text = undefined;
  }
  if (text === null) notFound();
  const title = text?.title ?? siteWords(TITLE[termo]);
  return (
    <Section spacing="compact">
      <BreadcrumbJsonLd items={[{ name: title, path: `/legal/${termo}` }]} />
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <SectionHeader as="h1" align="start" title={title} className="mb-0 md:mb-0" />
        {text === undefined ? (
          <Notice tone="error">{t("legal.unreadable")}</Notice>
        ) : text.body ? (
          <>
            {text.published_at ? (
              <p className="text-text-muted text-sm">
                {t("legal.version", { version: text.version ?? 1, day: identityDay(text.published_at) })}
              </p>
            ) : null}
            <Prose text={text.body} />
          </>
        ) : (
          <p className="text-text-secondary-dark">{t("legal.unpublished")}</p>
        )}
      </div>
    </Section>
  );
}
