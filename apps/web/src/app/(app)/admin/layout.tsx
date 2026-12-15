// The operator's console (docs/PLANO.md 4.2 and F1; parity OP-001 to OP-003): its own frame, for an operator at aal2
// only, who belongs to no firm on purpose. A session that must still use or register its factor is sent where the gate
// says, above every loading boundary; an operator in a support visit goes to the firm's pages, where the visit's band
// ends it; anyone else who is not an operator gets a 404 (parity OP-002). The fence is the
// database: every function of admin refuses whoever is not an operator at aal2.
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { gateFor, readViewer } from "../../../domains/identidade/index.ts";
import { operatorWords as t } from "../../../domains/operador/index.ts";
import { currentClaims } from "../../../infra/session.ts";
import { Button, ButtonLink } from "../../../ui/button.tsx";
import { Logo } from "../../../ui/logo.tsx";
import { NavLink } from "../../../ui/nav-link.tsx";
import { THEME_COOKIE, themeFrom } from "../../../ui/theme.ts";
import { say } from "../../../ui/words.ts";
import { signOutAction } from "../../actions/sign-out.ts";
import { switchThemeAction } from "../../actions/theme.ts";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const claims = await currentClaims();
  if (!claims) redirect("/entrar?next=%2Fadmin");
  const viewer = await readViewer(claims).catch(() => null);
  // In a support visit the operator reads as the person (parity OP-017): the console waits until the visit ends, and
  // the band on the firm's pages is the way back.
  if (viewer?.visit) redirect("/inicio");
  if (viewer && !viewer.operator) {
    if (viewer.code === "no_firm" || viewer.code === "ok") notFound();
    redirect(gateFor(viewer, (await headers()).get("x-path") ?? "/admin") ?? "/entrar");
  }
  const dark = themeFrom((await cookies()).get(THEME_COOKIE)?.value) === "dark";
  return (
    <div className="bg-background min-h-dvh">
      <header className="border-grey-100 bg-background-paper flex items-center justify-between gap-4 border-b px-4 py-3 md:px-8">
        <div className="flex items-center gap-4">
          <Logo />
          <span className="text-text-muted text-sm font-semibold">{t("console.title")}</span>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1">
          <ButtonLink href="/admin/conta" variant="text" size="sm">
            {t("console.account")}
          </ButtonLink>
          <form action={switchThemeAction}>
            <Button type="submit" variant="text" size="sm">
              {say(dark ? "frame.light" : "frame.dark")}
            </Button>
          </form>
          <form action={signOutAction}>
            <Button type="submit" variant="text" size="sm">
              {say("frame.sign_out")}
            </Button>
          </form>
        </div>
      </header>
      <nav aria-label={t("console.menu")} className="border-grey-100 bg-background-paper border-b px-4 py-2 md:px-8">
        <ul className="mx-auto flex max-w-5xl flex-wrap gap-1">
          <li>
            <NavLink href="/admin" exact>
              {t("console.overview")}
            </NavLink>
          </li>
          <li>
            <NavLink href="/admin/escritorios">{t("console.firms")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/contas">{t("console.accounts")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/pedidos">{t("console.requests")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/convites">{t("console.invitations")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/cobranca">{t("console.billing")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/modulos">{t("console.modules")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/ia">{t("console.ai")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/tribunais">{t("console.courts")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/calendario">{t("console.calendar")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/avisos">{t("console.announcements")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/conteudo">{t("console.content")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/termos">{t("console.terms")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/site">{t("console.site")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/leads">{t("console.leads")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/artigos">{t("console.articles")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/trabalhos">{t("console.jobs")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/copias">{t("console.backups")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/auditoria">{t("console.trails")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/whatsapp">{t("console.whatsapp")}</NavLink>
          </li>
          <li>
            <NavLink href="/admin/configuracoes">{t("console.settings")}</NavLink>
          </li>
        </ul>
      </nav>
      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 md:px-8">{children}</main>
    </div>
  );
}
