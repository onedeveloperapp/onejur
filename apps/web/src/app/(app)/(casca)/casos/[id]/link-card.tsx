"use client";

// The client's link on the case (parity CA-063, CA-064): what the link is now (sent, opened, until when) and the acts
// a person does while OneJur does not write on the firm's WhatsApp yet: make it, send it from the firm's own phone
// (copied, or opened on WhatsApp, either one recorded as sent), make a new one, end it. The address shows only right
// after it is made: only its hash is kept.
import { CopyIcon, LinkIcon, WhatsappLogoIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { endClientLinkAction, makeClientLinkAction, markLinkSentAction } from "./actions.ts";

export interface LinkCardWords {
  none: string;
  later: string;
  make: string;
  making: string;
  made: string;
  address: string;
  copy: string;
  copied: string;
  whatsapp: string;
  /** The message to the client with "{url}" left to fill. */
  message: string;
  renew: string;
  renewHint: string;
  end: string;
  ending: string;
  errors: Record<string, string>;
  failed: string;
}

export function LinkCard({
  caseId,
  live,
  phone,
  facts,
  words,
}: {
  caseId: string;
  /** Whether the case has a link in force now. */
  live: boolean;
  /** The claimant's phone in digits, for WhatsApp. */
  phone: string | null;
  /** The lines of what the link is now, said on the server. */
  facts: string[];
  words: LinkCardWords;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [address, setAddress] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [acting, setActing] = useState<"make" | "end" | null>(null);

  const fail = (code: string) => setSaid({ text: words.errors[code] ?? words.failed, error: true });

  const make = () => {
    setActing("make");
    setSaid(null);
    start(async () => {
      const made = await makeClientLinkAction(caseId);
      setActing(null);
      if (!made.ok) return fail(made.code);
      setAddress(`${window.location.origin}/c/${made.data.token}`);
      router.refresh();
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
      setSaid({ text: words.copied, error: false });
    } catch {
      setSaid(null);
    }
    sent("copied");
  };

  const whatsapp = () => {
    if (!address) return;
    const text = encodeURIComponent(words.message.replace("{url}", address));
    const to = phone ? `55${phone.replace(/^55/u, "")}` : "";
    window.open(`https://wa.me/${to}?text=${text}`, "_blank", "noopener,noreferrer");
    sent("whatsapp");
  };

  const end = () => {
    setActing("end");
    setSaid(null);
    start(async () => {
      const ended = await endClientLinkAction(caseId);
      setActing(null);
      if (!ended.ok) return fail(ended.code);
      setAddress(null);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {facts.length > 0 && !address ? (
        <ul className="text-text-secondary-dark flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      ) : null}
      {!live && !address ? <p className="text-text-secondary-dark text-sm">{words.none}</p> : null}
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
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant={live ? "outline" : "primary"} onClick={make} disabled={pending}>
            {acting === "make" ? words.making : live ? words.renew : words.make}
          </Button>
          {live ? (
            <Button variant="text" onClick={end} disabled={pending}>
              {acting === "end" ? words.ending : words.end}
            </Button>
          ) : null}
        </div>
      )}
      {live && !address ? <p className="text-text-muted text-xs">{words.renewHint}</p> : null}
      {said ? <Notice tone={said.error ? "error" : "success"}>{said.text}</Notice> : null}
      <p className="text-text-muted text-xs">{words.later}</p>
    </div>
  );
}
