// The social card (parity SP-020): the image a messenger, a social network and a search engine show beside a link to
// the site, 1200 by 630, served at /opengraph-image, the address every public page names (pageMetadata in the site's
// domain). It is drawn once, at the build, from what it shows: the light lockup read from its master SVG (rule 14:
// never redrawn here), the palette from the tokens' mirror and the phrase from BRAND, so a new master, palette or phrase
// reaches the card at the next build with no step of its own. The ground is the site's paper with the glow of the
// primary its sections use, and the line from the primary to the secondary. A missing master degrades to the name
// written, never to no card. Centred, since a feed crops a wide card to a near square and loses what is at its edges.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { BRAND } from "@onejur/content";
import { common, hsl, themes } from "@onejur/design-tokens";

export const alt = `${BRAND.name}: ${BRAND.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** How wide the lockup is drawn on the card. */
const LOCKUP_WIDTH = 600;

/** The light lockup as an image the renderer takes, with its proportion; null when the file cannot be read. */
async function lockup(): Promise<{ src: string; height: number } | null> {
  const svg = await readFile(path.join(process.cwd(), "public", "brand", "lockup-light.svg"), "utf8").catch(() => null);
  const box = svg ? /viewBox="0 0 (\d+) (\d+)"/u.exec(svg) : null;
  if (!svg || !box) return null;
  return {
    src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    height: Math.round((LOCKUP_WIDTH * Number(box[2])) / Number(box[1])),
  };
}

export default async function OpenGraphImage() {
  // The palette the site applies (theme-blue, ui/font.ts), in its light mode, the only one the site has.
  const palette = themes.blue.light;
  const art = await lockup();
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: hsl(common.light["background-paper"]),
        // The glow of the site's sections (Section's decor "glow"), from the primary.
        backgroundImage: `radial-gradient(ellipse 70% 60% at 50% 30%, ${hsl(palette.primary, 0.14)}, ${hsl(palette.primary, 0)} 70%)`,
      }}
    >
      {art ? (
        // The lockup as the box's background: the card is an image already, its alt the card's own (above).
        <div
          style={{
            width: LOCKUP_WIDTH,
            height: art.height,
            backgroundImage: `url(${art.src})`,
            backgroundSize: "100% 100%",
          }}
        />
      ) : (
        <div style={{ fontSize: 96, fontWeight: 700, color: hsl(common.light["text-primary-dark"]) }}>{BRAND.name}</div>
      )}
      <div
        style={{
          width: 170,
          height: 4,
          marginTop: 40,
          borderRadius: 2,
          background: `linear-gradient(90deg, ${hsl(palette.primary)} 0%, ${hsl(palette.secondary)} 100%)`,
        }}
      />
      <div
        style={{
          marginTop: 32,
          maxWidth: 860,
          textAlign: "center",
          textWrap: "balance",
          fontSize: 36,
          lineHeight: 1.35,
          color: hsl(common.light["text-secondary"]),
        }}
      >
        {BRAND.tagline}
      </div>
    </div>,
    size,
  );
}
