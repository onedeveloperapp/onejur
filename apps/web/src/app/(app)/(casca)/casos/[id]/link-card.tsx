"use client";

// The client's link on the case (parity CA-063, CA-064; the review of 2026-12-17, caso-1 and caso-13): what the link is
// now (sent, opened, until when) and the acts a person does on it. Where OneJur sends the link on the firm's WhatsApp,
// making it by hand steps back to the "⋯" ("Mandar eu mesmo"); otherwise "Fazer o link" is the card's act. The address
// shows only right after it is made (only its hash is kept): a copy that failed says so and records nothing, and a
// WhatsApp opened counts as sent only once the person says they sent it. A new link and ending it are in the "⋯", each
// confirmed with what follows.
import { CopyIcon, LinkIcon, WhatsappLogoIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { ActsMenu, type MenuAct } from "../../../../../ui/acts-menu.tsx";
import { Button } from "../../../../../ui/button.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { endClientLinkAction, makeClientLinkAction, markLinkSentAction } from "./actions.ts";

export interface LinkCardWords {
  none: string;
  make: string;
  making: string;
  made: string;
  address: string;
  copy: string;
  copied: string;
  copyFailed: string;
  whatsapp: string;
  whatsappAsk: string;
  whatsappSent: string;
  /** The message to the client with "{url}" left to fill. */
  message: string;
  ourselves: string;
  ourselvesTitle: string;
  ourselvesLine: string;
  renew: string;
  renewTitle: string;
  renewHint: string;
  end: string;
  endTitle: string;
  endLine: string;
  menu: string;
  back: string;
  working: string;
  errors: Record<string, string>;
  failed: string;
}

export function LinkCard({
  caseId,
  live,
  byOne,
  phone,
  facts,
  menuIcon,
  words,
}: {
  caseId: string;
  /** Whether the case has a link in force now. */
  live: boolean;
  /** Whether OneJur sends the link itself on the firm's WhatsApp: making it by hand then steps back. */
  byOne: boolean;
  /** The claimant's phone in digits, for WhatsApp. */
  phone: string | null;
  /** The lines of what the link is now, said on the server. */
  facts: string[];
  /** The "⋯", drawn on the server. */
  menuIcon: ReactNode;
  words: LinkCardWords;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [address, setAddress] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [acting, setActing] = useState<"make" | null>(null);
  // No link yet and OneJur will not send it: the person makes it.
  const makes = !live && !byOne;
  const [opened, setOpened] = useState(false);

  const fail = (code: string) => setSaid({ text: words.errors[code] ?? words.failed, error: true });

  /** Makes the link; the address shows once. A refusal comes back as its code, for the card or the act's dialog. */
  const makeLink = async (): Promise<{ code: string | null }> => {
    const made = await makeClientLinkAction(caseId);
    if (!made.ok) return { code: made.code };
    setSaid(null);
    setOpened(false);
    setAddress(`${window.location.origin}/c/${made.data.token}`);
    router.refresh();
    return { code: null };
  };

  const make = () => {
    setActing("make");
    setSaid(null);
    start(async () => {
      const { code } = await makeLink();
      setActing(null);
      if (code) fail(code);
    });
  };

  const sent = (how: "copied" | "whatsapp") =>
    start(async () => {
      const done = await markLinkSentAction(caseId, how);
      if (!done.ok) return fail(done.code);
      router.refresh();
    });

  const copy = async () => {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
    } catch {
      setSaid({ text: words.copyFailed, error: true });
      return;
    }
    setSaid({ text: words.copied, error: false });
    sent("copied");
  };

  const whatsapp = () => {
    if (!address) return;
    const text = encodeURIComponent(words.message.replace("{url}", address));
    const to = phone ? `55${phone.replace(/^55/u, "")}` : "";
    window.open(`https://wa.me/${to}?text=${text}`, "_blank", "noopener,noreferrer");
    setOpened(true);
  };

  const acts: MenuAct[] = [];
  if (!live && byOne) {
    acts.push({
      key: "ourselves",
      label: words.ourselves,
      title: words.ourselvesTitle,
      line: words.ourselvesLine,
      confirm: words.ourselves,
      run: () => makeLink(),
    });
  }
  if (live) {
    acts.push({
      key: "renew",
      label: words.renew,
      title: words.renewTitle,
      line: words.renewHint,
      confirm: words.renew,
      run: () => makeLink(),
    });
    acts.push({
      key: "end",
      label: words.end,
      title: words.endTitle,
      line: words.endLine,
      confirm: words.end,
      run: async () => {
        const ended = await endClientLinkAction(caseId);
        if (!ended.ok) return { code: ended.code };
        setAddress(null);
        router.refresh();
        return { code: null };
      },
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {address ? null : facts.length > 0 ? (
            <ul className="text-text-secondary-dark flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          ) : live ? null : (
            <p className="text-text-secondary-dark text-sm">{words.none}</p>
          )}
        </div>
        <ActsMenu
          label={words.menu}
          icon={menuIcon}
          acts={acts}
          words={{
            back: words.back,
            confirm: words.make,
            save: words.make,
            working: words.working,
            failed: words.failed,
            errors: words.errors,
          }}
        />
      </div>
      {address ? (
        <div className="flex flex-col gap-3">
          <Notice tone="success" icon={<LinkIcon size={18} />}>
            {words.made}
          </Notice>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {words.address}
            <input
              readOnly
              value={address}
              onFocus={(event) => event.currentTarget.select()}
              className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 font-mono text-sm font-normal"
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <Button onClick={copy} disabled={pending}>
              <CopyIcon size={18} aria-hidden />
              {words.copy}
            </Button>
            <Button variant="outline" onClick={whatsapp} disabled={pending}>
              <WhatsappLogoIcon size={18} aria-hidden />
              {words.whatsapp}
            </Button>
          </div>
          {opened ? (
            <p className="flex flex-wrap items-center gap-3 text-sm">
              <span className="text-text-secondary-dark">{words.whatsappAsk}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => {
                  setOpened(false);
                  sent("whatsapp");
                }}
              >
                {words.whatsappSent}
              </Button>
            </p>
          ) : null}
        </div>
      ) : makes ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={make} disabled={pending}>
            {acting === "make" ? words.making : words.make}
          </Button>
        </div>
      ) : null}
      {said ? <Notice tone={said.error ? "error" : "success"}>{said.text}</Notice> : null}
    </div>
  );
}
