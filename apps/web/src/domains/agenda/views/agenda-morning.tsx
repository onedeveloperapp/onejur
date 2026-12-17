"use client";

// The person's own e-mail of the morning and calendar link (parity TR-044, TR-045), in a panel of the Agenda: the e-mail
// on or off, with what it would say this morning, the same items, words and rule the worker writes it from, even where
// this environment sends no e-mail; and the address the iPhone, Outlook and Google subscribe to, shown this once when
// it is made (OneJur keeps only its hash), made again (the one before stops answering) or ended, each of these two
// asked once more first, since the calendar outside stops showing the agenda. Google and Outlook take hours to show a
// change, and the panel says so: what counts is OneJur and the e-mail. The e-mail's link (`?assinar=1`) opens it.
import { CalendarCheckIcon, CheckIcon, CopyIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useState } from "react";
import { Button, buttonClass } from "../../../ui/button.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Switch } from "../../../ui/switch.tsx";
import type { AddOutcome } from "./agenda-add.tsx";
import { type IslandWords, wordOf } from "./look.ts";

export type LinkOutcome = { ok: true; url: string; webcal: string } | { ok: false; said: string };

export interface MorningActions {
  setMorning: (on: boolean) => Promise<AddOutcome>;
  startLink: () => Promise<LinkOutcome>;
  endLink: () => Promise<AddOutcome>;
}

export interface MorningPreview {
  /** "terça-feira, 15 de dezembro": the day of Brasília it is the e-mail of. */
  day: string;
  businessDay: boolean;
  today: string[];
  next: string[];
}

export function MorningPanel({
  on: firstOn,
  linkSince,
  wholeFirm,
  inVisit,
  preview,
  words,
  actions,
  startOpen = false,
}: {
  on: boolean;
  /** When the person's calendar link was made, in words; null when there is none. */
  linkSince: string | null;
  wholeFirm: boolean;
  inVisit: boolean;
  preview: MorningPreview;
  words: IslandWords;
  actions: MorningActions;
  /** Open from the start, where a link of the e-mail led (`?assinar=1`). */
  startOpen?: boolean;
}) {
  const w = wordOf(words);
  const [open, setOpen] = useState(startOpen);
  const [asking, setAsking] = useState<"again" | "end" | null>(null);
  const [acting, setActing] = useState<"make" | "end" | null>(null);
  const [on, setOn] = useState(firstOn);
  const [hasLink, setHasLink] = useState(linkSince !== null);
  const [made, setMade] = useState<{ url: string; webcal: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ where: "email" | "link"; text: string } | null>(null);

  const flip = async (next: boolean) => {
    setBusy(true);
    setSaid(null);
    const outcome = await actions.setMorning(next).catch((): AddOutcome => ({ ok: false, said: w("cal.add.failed") }));
    setBusy(false);
    if (!outcome.ok) return setSaid({ where: "email", text: outcome.said });
    setOn(next);
    setSaid({ where: "email", text: w(next ? "cal.morning.on_saved" : "cal.morning.off_saved") });
  };

  const make = async () => {
    setAsking(null);
    setActing("make");
    setBusy(true);
    setSaid(null);
    setCopied(false);
    const outcome = await actions.startLink().catch((): LinkOutcome => ({ ok: false, said: w("cal.add.failed") }));
    setBusy(false);
    if (!outcome.ok) return setSaid({ where: "link", text: outcome.said });
    setMade({ url: outcome.url, webcal: outcome.webcal });
    setHasLink(true);
  };

  const end = async () => {
    setAsking(null);
    setActing("end");
    setBusy(true);
    setSaid(null);
    const outcome = await actions.endLink().catch((): AddOutcome => ({ ok: false, said: w("cal.add.failed") }));
    setBusy(false);
    if (!outcome.ok) return setSaid({ where: "link", text: outcome.said });
    setMade(null);
    setHasLink(false);
    setSaid({ where: "link", text: w("cal.link.ended") });
  };

  const nothing = preview.today.length === 0 && preview.next.length === 0;

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <CalendarCheckIcon size={18} aria-hidden />
        {w("cal.morning.open")}
      </Button>
      {open ? (
        <Drawer
          title={w("cal.morning.title")}
          closeLabel={w("cal.close")}
          closeIcon={<XIcon size={20} aria-hidden />}
          onClose={() => setOpen(false)}
        >
          <section aria-labelledby="agenda-manha" className="flex flex-col gap-3">
            <h3 id="agenda-manha" className="text-text-primary text-base font-bold">
              {w("cal.morning.heading")}
            </h3>
            <Switch
              name="agenda-email-manha"
              checked={on}
              disabled={busy || inVisit}
              onChange={(event) => void flip(event.target.checked)}
              label={w("cal.morning.switch")}
              hint={w(wholeFirm ? "cal.morning.whole_firm" : "cal.morning.mine")}
            />
            {said?.where === "email" ? (
              <p role="status" className="text-text-primary text-sm">
                {said.text}
              </p>
            ) : null}
            <div className="border-grey-100 flex flex-col gap-2 rounded-lg border p-3">
              <p className="text-text-primary text-sm font-semibold">
                {w("cal.morning.preview", { day: preview.day })}
              </p>
              {!preview.businessDay ? (
                <p className="text-text-secondary-dark text-sm">{w("cal.morning.not_business")}</p>
              ) : null}
              {nothing ? (
                <p className="text-text-secondary-dark text-sm">{w("cal.morning.nothing")}</p>
              ) : (
                <>
                  {preview.today.length > 0 ? (
                    <ul className="flex flex-col gap-1">
                      {preview.today.map((line) => (
                        <li key={line} className="text-text-primary text-sm">
                          {line}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-text-secondary-dark text-sm">{w("cal.morning.today_none")}</p>
                  )}
                  {preview.next.length > 0 ? (
                    <>
                      <p className="text-text-primary mt-1 text-sm font-semibold">{w("cal.morning.next")}</p>
                      <ul className="flex flex-col gap-1">
                        {preview.next.map((line) => (
                          <li key={line} className="text-text-primary text-sm">
                            {line}
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                </>
              )}
            </div>
          </section>

          <section aria-labelledby="agenda-link" className="flex flex-col gap-3">
            <h3 id="agenda-link" className="text-text-primary text-base font-bold">
              {w("cal.link.heading")}
            </h3>
            <p className="text-text-secondary-dark text-sm">{w("cal.link.line")}</p>
            <p className="text-text-secondary-dark text-sm">{w("cal.link.delay")}</p>
            {made ? (
              <div className="bg-success-tint flex flex-col gap-2 rounded-lg p-3">
                <p className="text-text-primary text-sm font-semibold">{w("cal.link.once")}</p>
                <p className="text-text-primary text-sm break-words">{made.url}</p>
                <span className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void navigator.clipboard
                        ?.writeText(made.url)
                        .then(() => setCopied(true))
                        .catch(() => setCopied(false))
                    }
                  >
                    {copied ? <CheckIcon size={16} aria-hidden /> : <CopyIcon size={16} aria-hidden />}
                    {w(copied ? "cal.link.copied" : "cal.link.copy")}
                  </Button>
                  <a href={made.webcal} className={buttonClass("outline", "sm")}>
                    {w("cal.link.subscribe")}
                  </a>
                </span>
              </div>
            ) : hasLink ? (
              <p className="text-text-primary text-sm">
                {linkSince ? w("cal.link.since", { day: linkSince }) : w("cal.link.active")}
              </p>
            ) : null}
            {asking ? (
              <div className="border-grey-100 flex flex-col gap-2 rounded-lg border p-3">
                <p className="text-text-primary text-sm">
                  {w(asking === "end" ? "cal.link.end_ask" : "cal.link.again_ask")}
                </p>
                <span className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy || inVisit} onClick={() => void (asking === "end" ? end() : make())}>
                    {w(asking === "end" ? "cal.link.end_yes" : "cal.link.again_yes")}
                  </Button>
                  <Button variant="text" size="sm" disabled={busy} onClick={() => setAsking(null)}>
                    {w("cal.link.keep")}
                  </Button>
                </span>
              </div>
            ) : (
              <span className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || inVisit}
                  onClick={() => (hasLink ? setAsking("again") : void make())}
                >
                  {busy && acting === "make" ? w("cal.link.making") : w(hasLink ? "cal.link.again" : "cal.link.make")}
                </Button>
                {hasLink ? (
                  <Button variant="text" size="sm" disabled={busy || inVisit} onClick={() => setAsking("end")}>
                    {busy && acting === "end" ? w("cal.link.ending") : w("cal.link.end")}
                  </Button>
                ) : null}
              </span>
            )}
            {hasLink && !made ? <p className="text-text-muted text-xs">{w("cal.link.again_note")}</p> : null}
            {said?.where === "link" ? (
              <p role="status" className="text-text-primary text-sm">
                {said.text}
              </p>
            ) : null}
          </section>
        </Drawer>
      ) : null}
    </>
  );
}
