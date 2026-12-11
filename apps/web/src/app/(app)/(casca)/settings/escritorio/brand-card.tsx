"use client";

// The firm's logo and main colour (parity ID-032), in Dados do escritório and in the setup's step "O escritório". The
// person picks the logo the firm already uses; the browser draws it into a PNG that fits 800 by 400 and reads its main
// colour by the rule marca-v1 (OneJur's reading, said beside it as one that may err); the PNG goes to its reserved
// address and is given as the logo, and the card says so while the worker's measure checks it. The colour is chosen
// in place, the picker's own swatch, or given back to the logo's; each act says what came of it in its own line. Who
// does not manage the firm account reads the brand and changes nothing. With no logo, the box shows the firm's name,
// as the client sees it.
import { brandColorOf, drawsOnLight, fitLogo, LOGO_BOX, LOGO_MIMES } from "@onejur/documents/brand";
import { PaletteIcon } from "@phosphor-icons/react/ssr";
import { putSigned } from "@onejur/storage/put";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, buttonClass } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { StateLine } from "../../../../../ui/state-line.tsx";
import { finishLogoAction, setColorAction, setLogoAction, startLogoAction } from "./brand-actions.ts";

export interface BrandWords {
  title: string;
  lead: string;
  noLogo: string;
  send: string;
  replace: string;
  types: string;
  preparing: string;
  sending: string;
  measuring: string;
  sent: string;
  logoAlt: string;
  color: string;
  colorRead: string;
  colorChosen: string;
  colorNoneLogo: string;
  colorNone: string;
  choose: string;
  giveBack: string;
  colorSaved: string;
  colorBack: string;
  light: string;
  onlyManagers: string;
  failed: string;
  errors: Record<string, string>;
}

export interface BrandData {
  logoFileId: string | null;
  logoState: "reserved" | "stored" | "rejected" | null;
  logoReason: string | null;
  logoColor: string | null;
  color: string | null;
  colorFrom: "logo" | "person" | null;
  canEdit: boolean;
}

/** The logo the person picked, drawn into a PNG that fits the box, and the colour the rule reads of it. */
async function prepare(file: File): Promise<{ png: Blob; color: string | null }> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    // An SVG with no size of its own is drawn to fill the box.
    const size = fitLogo(image.naturalWidth || LOGO_BOX.width, image.naturalHeight || LOGO_BOX.height);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("image_unreadable");
    context.drawImage(image, 0, 0, size.width, size.height);
    let color: string | null = null;
    try {
      const pixels = context.getImageData(0, 0, size.width, size.height).data;
      color = brandColorOf(
        new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength),
        size.width,
        size.height,
      );
    } catch {
      // A drawing the browser will not let be read gives no colour: the person chooses it.
      color = null;
    }
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("image_unreadable");
    return { png, color };
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Busy = "preparing" | "sending" | "color" | null;

export function BrandCard({
  data,
  words,
  firmName,
  framed = true,
}: {
  data: BrandData;
  words: BrandWords;
  firmName: string;
  /** In a page, a card of its own; inside a step, a group of the step's card. */
  framed?: boolean;
}) {
  const router = useRouter();
  const fileId = useId();
  const colorId = useId();
  const colorInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const fail = (code: string) => {
    if (!alive.current) return;
    setBusy(null);
    setSaid({ text: words.errors[code] ?? words.failed, error: true });
  };

  async function send(file: File) {
    if (!(LOGO_MIMES as readonly string[]).includes(file.type)) return fail("type_not_allowed");
    setSaid(null);
    setBusy("preparing");
    const prepared = await prepare(file).catch(() => null);
    if (!prepared) return fail("image_unreadable");
    setBusy("sending");
    const started = await startLogoAction(prepared.png.size);
    if (!started.ok) return fail(started.code);
    const put = await putSigned(started.data.uploadUrl, prepared.png, "image/png");
    if (!put.ok) return fail("upload_failed");
    const finished = await finishLogoAction(started.data.fileId);
    if (!finished.ok) return fail(finished.code);
    const set = await setLogoAction(started.data.fileId, prepared.color);
    if (!set.ok) return fail(set.code);
    if (!alive.current) return;
    setPreview(URL.createObjectURL(prepared.png));
    setBusy(null);
    setSaid({ text: words.sent, error: false });
    router.refresh();
  }

  async function choose(color: string | null, done: string) {
    setSaid(null);
    setBusy("color");
    const set = await setColorAction(color);
    if (!set.ok) return fail(set.code);
    if (!alive.current) return;
    setBusy(null);
    setSaid({ text: done, error: false });
    router.refresh();
  }

  // The picker says its colour once it closes (the native change, not every step of the drag): that is the choice.
  useEffect(() => {
    const input = colorInput.current;
    if (!input) return;
    const picked = () => {
      if (input.value.toLowerCase() !== data.color)
        void choose(input.value, words.colorSaved).catch(() => fail("failed"));
    };
    input.addEventListener("change", picked);
    return () => input.removeEventListener("change", picked);
  });

  const stored = data.logoState === "stored" && data.logoFileId !== null;
  const measuring = data.logoState === "reserved";
  const src = stored ? `/api/arquivos/${data.logoFileId}` : measuring ? preview : null;
  const source =
    data.colorFrom === "logo"
      ? words.colorRead
      : data.colorFrom === "person"
        ? words.colorChosen
        : data.logoFileId
          ? words.colorNoneLogo
          : words.colorNone;
  const status = busy === "preparing" ? words.preparing : busy === "sending" ? words.sending : (said?.text ?? null);

  const body = (
    <>
      {/* In the setup, the line says what the step changes; on the settings page, the definition sits behind the "i". */}
      {framed ? null : <p className="text-text-secondary-dark text-sm">{words.lead}</p>}
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <div className="flex w-full flex-col gap-2 sm:max-w-72">
          <div className="border-grey-100 bg-grey-25 flex h-28 items-center justify-center rounded-lg border p-3">
            {src ? (
              // The logo is the firm's own file, opened by a short signed address: no image optimizer in between.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt={words.logoAlt} className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="text-text-secondary-dark text-center text-base font-semibold">{firmName}</span>
            )}
          </div>
          {measuring ? <StateLine doing={words.measuring} /> : null}
          {data.logoState === "rejected" ? (
            <p className="text-text-primary flex items-center gap-1.5 text-sm">
              <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
              {words.errors[data.logoReason ?? ""] ?? words.errors.file_rejected ?? words.failed}
            </p>
          ) : null}
          {data.logoFileId === null ? <p className="text-text-muted text-sm">{words.noLogo}</p> : null}
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-text-primary text-sm font-semibold">{words.color}</p>
          <div className="flex items-center gap-3">
            {data.canEdit ? (
              <input
                key={data.color ?? "none"}
                ref={colorInput}
                id={colorId}
                type="color"
                aria-label={words.choose}
                defaultValue={data.color ?? data.logoColor ?? "#1a1a1f"}
                disabled={busy !== null}
                className="border-grey-100 size-10 shrink-0 cursor-pointer rounded-md border bg-transparent p-0.5"
              />
            ) : (
              <span
                aria-hidden
                className="border-grey-100 size-10 shrink-0 rounded-md border"
                style={{ background: data.color ?? "transparent" }}
              />
            )}
            {data.color ? <span className="text-text-primary font-mono text-sm">{data.color}</span> : null}
          </div>
          <p className="text-text-muted max-w-md text-sm">{source}</p>
          {data.color && !drawsOnLight(data.color) ? (
            <p className="text-text-secondary-dark max-w-md text-sm">{words.light}</p>
          ) : null}
          {data.canEdit ? (
            <div className="flex flex-wrap gap-2">
              <label
                htmlFor={colorId}
                className={buttonClass("outline", "sm", busy ? "pointer-events-none opacity-60" : "cursor-pointer")}
              >
                {words.choose}
              </label>
              {data.colorFrom === "person" && data.logoColor ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => void choose(null, words.colorBack).catch(() => fail("failed"))}
                >
                  {words.giveBack}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      {data.canEdit ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor={fileId}
              aria-disabled={busy !== null}
              className={buttonClass("outline", "md", busy ? "pointer-events-none opacity-60" : "cursor-pointer")}
            >
              {data.logoFileId ? words.replace : words.send}
            </label>
            <input
              id={fileId}
              type="file"
              accept={LOGO_MIMES.join(",")}
              className="sr-only"
              disabled={busy !== null}
              onChange={(event) => {
                const picked = event.target.files?.[0];
                event.target.value = "";
                if (picked) void send(picked).catch(() => fail("failed"));
              }}
            />
            <p
              role="status"
              className={
                said?.error && !busy
                  ? "text-text-primary flex items-center gap-1.5 text-sm"
                  : "text-text-secondary-dark text-sm"
              }
            >
              {said?.error && !busy ? <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" /> : null}
              {status}
            </p>
          </div>
          <p className="text-text-muted text-sm">{words.types}</p>
        </div>
      ) : (
        <p className="text-text-muted text-sm">{words.onlyManagers}</p>
      )}
    </>
  );

  return framed ? (
    <Card>
      <CardTitle icon={<PaletteIcon size={22} aria-hidden />} hint={words.lead}>
        {words.title}
      </CardTitle>
      {body}
    </Card>
  ) : (
    <Group title={words.title}>{body}</Group>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="text-text-primary mb-2 text-base font-bold">{title}</legend>
      {children}
    </fieldset>
  );
}
