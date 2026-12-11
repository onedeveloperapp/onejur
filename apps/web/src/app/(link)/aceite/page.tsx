// The acceptance of a legal text in force (parity ID-A01; D9): opened by the gate when a person owes one, a version
// published after they created the account. Each text is read here or in a tab of its own; accepting opens the page
// they were going to. Nothing else is asked, and leaving is always at hand.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { gateFor, identityWords as t, readTermsOwed, safeNext } from "../../../domains/identidade/index.ts";
import { currentClaims } from "../../../infra/session.ts";
import { Button } from "../../../ui/button.tsx";
import { Logo } from "../../../ui/logo.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { Prose } from "../../../ui/prose.tsx";
import { signOutAction } from "../../actions/sign-out.ts";
import { AcceptForm } from "./accept-form.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AcceptPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const claims = await currentClaims();
  if (!claims) redirect(`/entrar?next=${encodeURIComponent(next)}`);
  const read = await readTermsOwed(claims).catch(() => null);
  if (read && !read.viewer.terms_due) redirect(gateFor(read.viewer, next) ?? next);
  const owed = read?.terms.filter((term) => !term.accepted) ?? [];
  return (
    <div className="flex flex-col gap-6 py-10">
      <Logo />
      <div className="flex flex-col gap-2">
        <h1 className="text-text-primary-dark text-2xl font-extrabold">
          {owed.length === 1 ? t("terms.title_one") : t("terms.title")}
        </h1>
        <p className="text-text-secondary-dark">{t("terms.lead")}</p>
      </div>
      {read ? null : <Notice tone="error">{t("legal.unreadable")}</Notice>}
      <div className="flex flex-col gap-3">
        {owed.map((term) => (
          <details key={term.id} className="border-grey-100 bg-background-paper rounded-xl border px-4 py-3">
            <summary className="text-text-primary cursor-pointer font-semibold">{term.title}</summary>
            <div className="mt-3 flex flex-col gap-3">
              <div className="max-h-80 overflow-y-auto pr-1" tabIndex={0} role="region" aria-label={term.title}>
                <Prose text={term.body} className="text-sm" />
              </div>
              <a
                href={`/legal/${term.key}`}
                target="_blank"
                rel="noreferrer"
                className="self-start text-sm font-semibold"
              >
                {t("terms.open")}
              </a>
            </div>
          </details>
        ))}
      </div>
      {owed.length > 0 ? (
        <AcceptForm
          next={next}
          ids={owed.map((term) => term.id)}
          words={{
            agree: owed.length === 1 ? t("terms.agree_one") : t("terms.agree"),
            accept: t("terms.accept"),
            accepting: t("terms.accepting"),
            changed: t("terms.changed"),
            failed: t("error.failed"),
          }}
        />
      ) : null}
      <form action={signOutAction}>
        <Button type="submit" variant="text" size="sm">
          {t("sign_out")}
        </Button>
      </form>
    </div>
  );
}
