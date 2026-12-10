// The root layout of the logged area (docs/PLANO.md 4.6): the document, the face and the palette. The frame (menu,
// header with the bell and the drawer of what waits, the line "o OneJur está atrasado") is the layout of (casca), so
// the kit's page, which is not published, can draw the frame with invented data and no session.
import type { ReactNode } from "react";
import { rootClass } from "../../ui/font.ts";
import "../globals.css";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={rootClass}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
