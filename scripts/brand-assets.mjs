/**
 * Derives every raster of the brand from the master SVGs (rule 14; docs/PLANO.md, "O logo provisório"), so none is
 * ever exported by hand. The masters are the four files in apps/web/public/brand/, which this script only reads:
 *
 *   mark-light.svg    the mark for light surfaces (the blue tile): every square raster below
 *   mark-dark.svg     the mark for dark surfaces (the cyan tile): the dark tab strip's favicon
 *   lockup-light.svg  the lockup for light surfaces: the top of the e-mails
 *   lockup-dark.svg   read by the logo component alone
 *
 * It writes, in apps/web/:
 *
 *   public/brand/mark-512.png          512 px, transparent corners: the icon a search engine reads (it evaluates no
 *                                      media query), the Organization logo of the site's structured data, the
 *                                      manifest's large icon and the notices'
 *   public/brand/mark-192.png          192 px, transparent corners: the manifest's small icon
 *   public/brand/apple-touch-icon.png  180 px, full bleed: iOS paints black behind transparent pixels and applies its
 *                                      own mask, so this one has no rounded corners
 *   public/brand/favicon-light.ico     16, 32 and 48 px, for a light tab strip
 *   public/brand/favicon-dark.ico      16, 32 and 48 px, for a dark tab strip
 *   public/favicon.ico                 the light one again, for whoever asks for /favicon.ico reading no <link>
 *   public/brand/email-logo.png        the light lockup at three times the 32 px the e-mails draw it at
 *                                      (EMAIL_LOGO in apps/web/src/infra/email.ts), on the e-mail's paper
 *   extension/icon-128.png             128 px exactly, the extension's icon, copied into its build by build.mjs
 *
 * The social card is not here: apps/web/src/app/opengraph-image.tsx draws it at the build from the light lockup, the
 * tokens and the phrase of BRAND, so a new phrase or palette needs no run of this script.
 *
 * Usage: `npm run brand:assets` (after replacing a master; commit what it writes with the masters). sharp comes with
 * @onejur/documents.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { EMAIL_COLORS } from "../packages/email/src/layout.ts";

const WEB = path.resolve(import.meta.dirname, "../apps/web");
const BRAND = path.join(WEB, "public", "brand");
const MASTERS = {
  markLight: path.join(BRAND, "mark-light.svg"),
  markDark: path.join(BRAND, "mark-dark.svg"),
  lockupLight: path.join(BRAND, "lockup-light.svg"),
};
const ICO_SIZES = [16, 32, 48];
/** Three times the 32 px EMAIL_LOGO in apps/web/src/infra/email.ts draws it at (its test holds the two together). */
const EMAIL_LOGO_HEIGHT = 96;

/** The viewBox of a master, which says its proportion. */
function viewBox(file) {
  const found = /viewBox="0 0 (\d+) (\d+)"/u.exec(readFileSync(file, "utf8"));
  if (!found) throw new Error(`${path.relative(WEB, file)} has no integer viewBox`);
  return { width: Number(found[1]), height: Number(found[2]) };
}

/**
 * A master drawn at `height` px, its width in its own proportion. The vector is rendered at the size asked, never
 * scaled from another raster, so the 16 px favicon is as sharp as the 512 px mark.
 */
async function render(file, height) {
  const box = viewBox(file);
  const width = Math.round((height * box.width) / box.height);
  return sharp(readFileSync(file), { density: (72 * height) / box.height }).resize(width, height, { fit: "fill" });
}

const png = async (image) => (await image).png({ compressionLevel: 9 }).toBuffer();

/** "#rrggbb" to sharp's colour. */
const rgb = (hex) => ({
  r: Number.parseInt(hex.slice(1, 3), 16),
  g: Number.parseInt(hex.slice(3, 5), 16),
  b: Number.parseInt(hex.slice(5, 7), 16),
});

/**
 * One ICO of BMP entries (32-bit BGRA plus the 1-bit mask the format still asks for): every reader of .ico takes
 * them, the ones that predate PNG entries included.
 */
async function ico(file) {
  const images = [];
  for (const size of ICO_SIZES) {
    const { data } = await (await render(file, size)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const header = Buffer.alloc(40);
    header.writeUInt32LE(40, 0); // BITMAPINFOHEADER
    header.writeInt32LE(size, 4);
    header.writeInt32LE(size * 2, 8); // the colour rows and the mask's
    header.writeUInt16LE(1, 12);
    header.writeUInt16LE(32, 14);
    header.writeUInt32LE(size * size * 4, 20);
    const pixels = Buffer.alloc(size * size * 4);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const from = (y * size + x) * 4;
        const to = ((size - 1 - y) * size + x) * 4; // the rows go bottom up
        pixels[to] = data[from + 2];
        pixels[to + 1] = data[from + 1];
        pixels[to + 2] = data[from];
        pixels[to + 3] = data[from + 3];
      }
    }
    const maskRow = Math.ceil(size / 32) * 4; // one bit a pixel, each row padded to 32 bits
    images.push({ size, bytes: Buffer.concat([header, pixels, Buffer.alloc(maskRow * size)]) });
  }
  const directory = Buffer.alloc(6 + images.length * 16);
  directory.writeUInt16LE(1, 2); // an icon
  directory.writeUInt16LE(images.length, 4);
  let offset = directory.length;
  images.forEach((image, index) => {
    const entry = 6 + index * 16;
    directory.writeUInt8(image.size, entry);
    directory.writeUInt8(image.size, entry + 1);
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(image.bytes.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += image.bytes.length;
  });
  return Buffer.concat([directory, ...images.map((image) => image.bytes)]);
}

const written = [];
function write(relative, bytes) {
  writeFileSync(path.join(WEB, relative), bytes);
  written.push(`apps/web/${relative} (${bytes.length} bytes)`);
}

write("public/brand/mark-512.png", await png(render(MASTERS.markLight, 512)));
write("public/brand/mark-192.png", await png(render(MASTERS.markLight, 192)));

// The tile's colour is read from the art (the middle of its top edge), so a new master brings its own colour here.
const touch = await (await render(MASTERS.markLight, 180)).ensureAlpha().raw().toBuffer();
const at = (4 * 180 + 90) * 4;
write(
  "public/brand/apple-touch-icon.png",
  await png(
    (await render(MASTERS.markLight, 180)).flatten({
      background: { r: touch[at], g: touch[at + 1], b: touch[at + 2] },
    }),
  ),
);

const lightIco = await ico(MASTERS.markLight);
write("public/brand/favicon-light.ico", lightIco);
write("public/brand/favicon-dark.ico", await ico(MASTERS.markDark));
write("public/favicon.ico", lightIco);

write(
  "public/brand/email-logo.png",
  await png(
    (await render(MASTERS.lockupLight, EMAIL_LOGO_HEIGHT)).flatten({
      background: rgb(EMAIL_COLORS["background-paper"]),
    }),
  ),
);

write("extension/icon-128.png", await png(render(MASTERS.markLight, 128)));

console.log(written.map((line) => `wrote ${line}`).join("\n"));
