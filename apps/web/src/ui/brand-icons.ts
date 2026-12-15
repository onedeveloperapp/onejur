// The product's icons (parity SP-022, SP-034; rule 14): the rasters `npm run brand:assets` derives from the master
// SVGs in apps/web/public/brand/, by their public address, and the icons every root layout of the product declares.
import type { Metadata } from "next";

export const BRAND_IMAGES = {
  /** The square mark, 512 px: the icon a search engine reads, the Organization logo, the manifest's large icon. */
  mark512: "/brand/mark-512.png",
  /** The square mark, 192 px: the manifest's small icon. */
  mark192: "/brand/mark-192.png",
  /** The home-screen tile, 180 px, full bleed (iOS paints black behind transparent corners). */
  appleTouch: "/brand/apple-touch-icon.png",
  faviconLight: "/brand/favicon-light.ico",
  faviconDark: "/brand/favicon-dark.ico",
} as const;

const ICO_SIZES = "16x16 32x32 48x48";

export const BRAND_ICONS: NonNullable<Metadata["icons"]> = {
  icon: [
    // With no condition, first: a search engine evaluates no media query, and with only the two below it would fall
    // back to /favicon.ico, 48 px at most, enlarged in its result.
    { url: BRAND_IMAGES.mark512, type: "image/png", sizes: "512x512" },
    { url: BRAND_IMAGES.faviconLight, sizes: ICO_SIZES, media: "(prefers-color-scheme: light)" },
    { url: BRAND_IMAGES.faviconDark, sizes: ICO_SIZES, media: "(prefers-color-scheme: dark)" },
  ],
  apple: { url: BRAND_IMAGES.appleTouch, sizes: "180x180" },
};
