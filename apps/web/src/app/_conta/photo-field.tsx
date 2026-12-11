"use client";

// The person's photo (parity ID-039): picked, cut square by the browser, sent to its reserved address and given as
// theirs, each step said in place; "Tirar" brings the initials back. While the worker's measure checks it, the photo
// just sent shows here alone.
import { putSigned } from "@onejur/storage/put";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Avatar } from "../../ui/avatar.tsx";
import { Button, buttonClass } from "../../ui/button.tsx";
import { StateLine } from "../../ui/state-line.tsx";
import { removePhotoAction, setPhotoAction, startPhotoAction } from "../actions/account.ts";
import { PHOTO_MIMES, preparePhoto } from "./photo-prepare.ts";

export interface PhotoWords {
  label: string;
  send: string;
  change: string;
  remove: string;
  preparing: string;
  sending: string;
  measuring: string;
  set: string;
  removed: string;
  failed: string;
  errors: Record<string, string>;
}

export function PhotoField({
  name,
  photo,
  state,
  words,
}: {
  name: string;
  photo: string | null;
  state: "reserved" | "stored" | "rejected" | null;
  words: PhotoWords;
}) {
  const router = useRouter();
  const id = useId();
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ line: string; error: boolean } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const fail = (code: string) => {
    setBusy(null);
    setSaid({ line: words.errors[code] ?? words.failed, error: true });
  };

  async function send(file: File) {
    setSaid(null);
    setBusy(words.preparing);
    const png = await preparePhoto(file).catch(() => null);
    if (!png) return fail("image_unreadable");
    setBusy(words.sending);
    const started = await startPhotoAction(png.size);
    if (started.code !== null) return fail(started.code);
    const put = await putSigned(started.uploadUrl, png, "image/png");
    if (!put.ok) return fail("upload_failed");
    const { code } = await setPhotoAction(started.fileId);
    if (code) return fail(code);
    setPreview(URL.createObjectURL(png));
    setBusy(null);
    setSaid({ line: words.set, error: false });
    router.refresh();
  }

  async function remove() {
    setSaid(null);
    setBusy(words.remove);
    const { code } = await removePhotoAction();
    if (code) return fail(code);
    setPreview(null);
    setBusy(null);
    setSaid({ line: words.removed, error: false });
    router.refresh();
  }

  const src = photo && state === "stored" ? `/api/arquivos/${photo}` : photo && state === "reserved" ? preview : null;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar name={name} src={src} className="size-16 text-lg" />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={id}
            className={buttonClass("outline", "sm", busy ? "pointer-events-none opacity-60" : "cursor-pointer")}
          >
            {photo ? words.change : words.send}
          </label>
          <input
            id={id}
            type="file"
            aria-label={words.label}
            accept={PHOTO_MIMES.join(",")}
            className="sr-only"
            disabled={busy !== null}
            onChange={(event) => {
              const picked = event.target.files?.[0];
              event.target.value = "";
              if (picked) void send(picked).catch(() => fail("failed"));
            }}
          />
          {photo ? (
            <Button
              variant="text"
              size="sm"
              disabled={busy !== null}
              onClick={() => void remove().catch(() => fail("failed"))}
            >
              {words.remove}
            </Button>
          ) : null}
        </div>
        {busy ? <StateLine doing={busy} /> : null}
        {!busy && !said && state === "reserved" ? <StateLine doing={words.measuring} /> : null}
        {said && !busy ? (
          <p
            role={said.error ? "alert" : "status"}
            className={
              said.error ? "text-text-primary flex items-center gap-1.5 text-sm" : "text-text-secondary-dark text-sm"
            }
          >
            {said.error ? <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" /> : null}
            {said.line}
          </p>
        ) : null}
      </div>
    </div>
  );
}
