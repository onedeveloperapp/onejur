// The root layout of the public site (docs/PLANO.md 4.6): static, with no client's theme, no toast or menu provider and
// no catalog in the HTML. F8 builds the site on it.
import type { ReactNode } from "react";
import "../globals.css";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh bg-white text-neutral-900 antialiased">{children}</body>
    </html>
  );
}
