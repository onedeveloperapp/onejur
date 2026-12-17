"use client";

// A ready answer kept or changed (parity AT-056): its shortcut and its text, in the kit's side panel, which asks before
// closing on what was typed (atendimento-24); what is typed stays when the database refuses (a shortcut the firm
// already has). Kept, the page says so above the list (atendimento-25).
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Button, type ButtonVariant } from "../../../../../ui/button.tsx";
import { Drawer } from "../../../../../ui/drawer.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { saveQuickReplyAction } from "./actions.ts";

export interface ReplyWords {
  open: string;
  title: string;
  close: string;
  shortcut: string;
  shortcutHint: string;
  body: string;
  save: string;
  saving: string;
  failed: string;
  errors: Record<string, string>;
}

export function ReplyForm({
  reply,
  words,
  closeIcon,
  variant,
}: {
  reply: { id: string; shortcut: string; body: string } | null;
  words: ReplyWords;
  /** The panel's "x", drawn on the server. */
  closeIcon: ReactNode;
  variant?: ButtonVariant;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [shortcut, setShortcut] = useState(reply?.shortcut ?? "");
  const [body, setBody] = useState(reply?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();

  const save = async () => {
    setBusy(true);
    setSaid(null);
    const done = await saveQuickReplyAction(reply?.id ?? null, shortcut, body).catch(() => null);
    setBusy(false);
    if (!done) return setSaid(words.failed);
    if (!done.ok) return setSaid(words.errors[done.code] ?? words.failed);
    setOpen(false);
    if (!reply) {
      setShortcut("");
      setBody("");
    }
    start(() => router.push(`/settings/mensagens?feito=${done.id}`, { scroll: false }));
  };

  return (
    <>
      <Button size="sm" variant={variant ?? (reply ? "text" : "outline")} onClick={() => setOpen(true)}>
        {words.open}
      </Button>
      {open ? (
        <Drawer
          title={words.title}
          closeLabel={words.close}
          closeIcon={closeIcon}
          onClose={() => setOpen(false)}
          footer={
            <span className="flex flex-wrap items-center gap-3">
              <Button onClick={() => void save()} disabled={busy || shortcut.trim() === "" || body.trim() === ""}>
                {busy ? words.saving : words.save}
              </Button>
              {said ? (
                <span role="alert" className="text-text-primary text-sm">
                  {said}
                </span>
              ) : null}
            </span>
          }
        >
          <Field
            name={`atalho-${reply?.id ?? "novo"}`}
            label={words.shortcut}
            hint={words.shortcutHint}
            value={shortcut}
            maxLength={30}
            onChange={(event) => setShortcut(event.target.value)}
          />
          <TextAreaField
            name={`texto-${reply?.id ?? "novo"}`}
            label={words.body}
            value={body}
            rows={6}
            maxLength={4096}
            onChange={(event) => setBody(event.target.value)}
          />
        </Drawer>
      ) : null}
    </>
  );
}
