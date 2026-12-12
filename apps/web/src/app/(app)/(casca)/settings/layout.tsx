// The settings (parity ID-038; the product rule "each setting has one home", the owner, 2026-11-11): "Sua conta" is
// the person's (Perfil, Segurança, Atuação profissional, Seus dados), "Escritório" the firm's (Dados do escritório, Roteiros
// das áreas, Plano e pagamentos, Módulos, parity ID-044, Conexões, parity ID-045, O que o OneJur decide, parity IA-018,
// Acesso do suporte, parity OP-018; the team has its own page in the main menu). The groups that come with their parts
// (Mensagens ao cliente, a module's own) join this menu with their pages: a link to a page that does not exist would be a dead end. On a phone
// each group is a line over the page, its links wrapping, so the page the person is on is always in sight.
import type { ReactNode } from "react";
import { billingWords } from "../../../../domains/escritorio/index.ts";
import { iaWords } from "../../../../domains/ia/index.ts";
import { identityWords as t } from "../../../../domains/identidade/index.ts";
import { NavLink } from "../../../../ui/nav-link.tsx";
import { atendimentoWords } from "../../../../domains/atendimento/index.ts";

const GROUPS = [
  {
    title: t("settings.group_account"),
    links: [
      { href: "/settings", label: t("settings.profile"), exact: true },
      { href: "/settings/seguranca", label: t("settings.security") },
      { href: "/settings/atuacao", label: t("settings.practice") },
      { href: "/settings/seus-dados", label: t("settings.data") },
    ],
  },
  {
    title: t("settings.group_firm"),
    links: [
      { href: "/settings/escritorio", label: t("settings.firm") },
      { href: "/settings/roteiros", label: t("settings.scripts") },
      { href: "/settings/plano", label: billingWords("plan.title") },
      { href: "/settings/modulos", label: billingWords("modules.title") },
      { href: "/settings/conexoes", label: t("settings.connections") },
      { href: "/settings/mensagens", label: atendimentoWords("quick.title") },
      { href: "/settings/autonomia", label: iaWords("autonomy.title") },
      { href: "/settings/suporte", label: t("settings.support") },
    ],
  },
] as const;

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-start md:gap-8">
      <nav aria-label={t("settings.title")} className="md:sticky md:top-6 md:w-56 md:shrink-0">
        <div className="flex flex-col gap-3 md:gap-6">
          {GROUPS.map((group) => (
            <div key={group.title} className="flex flex-col gap-1">
              <p className="text-text-muted px-3 text-xs font-bold tracking-wide uppercase">{group.title}</p>
              <ul className="flex flex-wrap gap-1 md:flex-col">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <NavLink href={link.href} exact={"exact" in link ? link.exact : false} over={["/espera"]}>
                      {link.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>
      <div className="flex min-w-0 flex-1 flex-col gap-6">{children}</div>
    </div>
  );
}
