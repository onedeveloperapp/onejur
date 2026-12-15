// The app as a phone installs it (parity AT-054): it opens on the attendance, where the browser's notices lead. Its
// icons are the square mark the brand's script derives (parity SP-022).
import type { MetadataRoute } from "next";
import { BRAND } from "@onejur/content";
import { BRAND_IMAGES } from "../ui/brand-icons.ts";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND.name,
    short_name: BRAND.name,
    start_url: "/atendimento",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    lang: "pt-BR",
    icons: [
      { src: BRAND_IMAGES.mark192, sizes: "192x192", type: "image/png" },
      { src: BRAND_IMAGES.mark512, sizes: "512x512", type: "image/png" },
    ],
  };
}
