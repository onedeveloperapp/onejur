// The root layout of the logged area (docs/PLANO.md 4.6). The frame (menu, header with the bell and the drawer of what
// waits, the line "o Onejuri está atrasado") comes with the kit and the owner's canvas (D2).
import type { ReactNode } from "react";
import "../globals.css";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh bg-neutral-50 text-neutral-900 antialiased">{children}</body>
    </html>
  );
}
