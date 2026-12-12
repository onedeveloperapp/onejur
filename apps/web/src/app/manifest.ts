// The app as a phone installs it (parity AT-054): it opens on the attendance, where the browser's notices lead.
import type { MetadataRoute } from "next";
import { BRAND } from "@onejur/content";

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
  };
}
