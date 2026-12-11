// A legal text of OneJur in force (parity OP-024, ID-067), public and read by its key: /legal/termos,
// /legal/privacidade, /legal/cookies. Until the company publishes it (D9), the page says so; F8 brings it into the
// site's frame and its index.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { identityDay, identityWords as t, readLegalText } from "../../../../domains/identidade/index.ts";
import { Logo } from "../../../../ui/logo.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { Prose } from "../../../../ui/prose.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function LegalPage({ params }: { params: Promise<{ termo: string }> }) {
  const { termo } = await params;
  let text: Awaited<ReturnType<typeof readLegalText>>;
  try {
    text = await readLegalText(termo);
  } catch {
    return (
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">
        <Logo />
        <Notice tone="error">{t("legal.unreadable")}</Notice>
      </main>
    );
  }
  if (!text) notFound();
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">
      <Logo />
      <div className="flex flex-col gap-1">
        <h1 className="text-text-primary-dark text-3xl font-extrabold">{text.title ?? text.name}</h1>
        {text.published_at ? (
          <p className="text-text-muted text-sm">
            {t("legal.version", { version: text.version ?? 1, day: identityDay(text.published_at) })}
          </p>
        ) : null}
      </div>
      {text.body ? <Prose text={text.body} /> : <p className="text-text-secondary-dark">{t("legal.unpublished")}</p>}
    </main>
  );
}
