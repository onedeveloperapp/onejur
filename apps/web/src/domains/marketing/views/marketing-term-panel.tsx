"use client";

// The marketing term (parity MK-030), opened by the address (?termo=1), or in place of a new segment's panel while the
// firm has not accepted it (the term's line of attention only when somebody wants a segment): the text in force as the
// operator published it (drawn on the server and given here), its version and day, what is owed of it, and, for who
// decides for the firm while the firm has not accepted that version, "Aceitar pelo escritório" with what the acceptance
// means said before it; once accepted, the person goes where they were going (the new segment). A version that left
// force while the person read is refused by the database, and the page then shows the new one.
import { XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "../../../ui/button.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Notice } from "../../../ui/notice.tsx";

export function MarketingTermPanel({
  term,
  version,
  acceptable,
  line,
  closeHref,
  doneHref,
  accept,
  words,
  children,
}: {
  term: string;
  /** "Versão 1, publicada em 16/12/2026". */
  version: string;
  /** Whether the person may accept it now: who decides for the firm, while the firm has not accepted this version. */
  acceptable: boolean;
  /** What is owed of the term, said before its text: a partner accepts it; none once accepted. */
  line?: string | null;
  closeHref: string;
  /** Where the person goes once the firm accepted: what they wanted the term for; closing by default. */
  doneHref?: string;
  accept: (term: string) => Promise<{ code: string | null }>;
  words: Record<string, string>;
  /** The text, drawn on the server. */
  children: ReactNode;
}) {
  const router = useRouter();
  const w = (key: string) => words[key] ?? "";
  const [said, setSaid] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const close = () => router.push(closeHref, { scroll: false });

  const confirm = () =>
    start(async () => {
      setSaid(null);
      const result = await accept(term).catch(() => ({ code: "failed" }));
      if (result.code) {
        setSaid(words[`error.${result.code}`] ?? w("error.failed"));
        if (result.code === "term_changed") router.refresh();
        return;
      }
      router.push(doneHref ?? closeHref, { scroll: false });
      router.refresh();
    });

  return (
    <Drawer
      title={w("term.title")}
      closeLabel={w("term.close")}
      closeIcon={<XIcon size={22} aria-hidden />}
      onClose={close}
      wide
      footer={
        <div className="flex flex-col gap-2">
          {said ? (
            <p role="status" className="text-text-primary flex items-center gap-2 text-sm font-semibold">
              <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
              {said}
            </p>
          ) : null}
          {acceptable ? <p className="text-text-secondary-dark m-0 text-sm">{w("term.accept_line")}</p> : null}
          <span className="flex flex-wrap items-center gap-2">
            {acceptable ? (
              <Button disabled={pending} onClick={confirm}>
                {w("term.accept")}
              </Button>
            ) : null}
            <Button variant={acceptable ? "text" : "primary"} disabled={pending} onClick={close}>
              {w("term.close")}
            </Button>
          </span>
        </div>
      }
    >
      {line ? <Notice tone="info">{line}</Notice> : null}
      <p className="text-text-muted m-0 text-sm">{version}</p>
      {children}
    </Drawer>
  );
}
