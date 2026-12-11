"use client";

// What OneJur tells every firm (parity OP-027; ID-069), at the top of every page of the logged area: the title, what
// it says, the page it opens, and the x that sets it aside for good. It leaves the page at once, and comes back with
// its reason only if it could not be kept. In a support visit nothing is written, so there is no x.
import { InfoIcon, WarningIcon, XIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { useState } from "react";
import type { Announcement } from "../../../domains/plataforma/index.ts";
import { dismissAnnouncementAction } from "../../actions/dismiss-announcement.ts";
import { cn } from "../../../ui/cn.ts";
import { ICON, TINT, type Tone } from "../../../ui/tone.ts";

const TONE: Record<Announcement["level"], Tone> = { info: "primary", warning: "warning", critical: "error" };

export function Announcements({
  items,
  canDismiss,
  words,
}: {
  items: Announcement[];
  canDismiss: boolean;
  words: { label: string; open: string; dismiss: string; failed: string };
}) {
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState<string | null>(null);
  const shown = items.filter((item) => !gone.has(item.id));
  if (shown.length === 0) return null;
  const dismiss = async (id: string) => {
    setFailed(null);
    setGone((current) => new Set([...current, id]));
    const done = await dismissAnnouncementAction(id).catch(() => ({ code: "failed" }));
    if (done.code) {
      setGone((current) => new Set([...current].filter((one) => one !== id)));
      setFailed(id);
    }
  };
  return (
    <section aria-label={words.label} className="flex flex-col gap-2 px-4 pt-4 md:px-8">
      {shown.map((item) => {
        const tone = TONE[item.level];
        const Icon = item.level === "info" ? InfoIcon : WarningIcon;
        return (
          <div
            key={item.id}
            role={item.level === "critical" ? "alert" : "status"}
            className={cn("text-text-primary flex items-start gap-2.5 rounded-md px-3.5 py-2 text-sm", TINT[tone])}
          >
            <span aria-hidden className={cn("flex h-8 shrink-0 items-center", ICON[tone])}>
              <Icon size={20} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 py-1.5">
              <span className="font-semibold">{item.title}</span>
              {item.body ? <span className="whitespace-pre-line">{item.body}</span> : null}
              {item.link ? (
                item.link.startsWith("/") ? (
                  <Link href={item.link} prefetch={false} className="self-start font-semibold">
                    {words.open}
                  </Link>
                ) : (
                  <a href={item.link} target="_blank" rel="noreferrer" className="self-start font-semibold">
                    {words.open}
                  </a>
                )
              ) : null}
              {failed === item.id ? <span>{words.failed}</span> : null}
            </div>
            {canDismiss ? (
              <button
                type="button"
                aria-label={`${words.dismiss}: ${item.title}`}
                onClick={() => void dismiss(item.id)}
                className="text-text-muted hover:bg-grey-25 -mr-1.5 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-md"
              >
                <XIcon size={18} aria-hidden />
              </button>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}
