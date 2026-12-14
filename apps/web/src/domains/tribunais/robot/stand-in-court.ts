import { cnjCheckDigits } from "@onejur/rules/cnj";
import type { PlanInput } from "./runner.ts";
import type { PlanAction, ScreenPlan } from "./plan.ts";

/**
 * A court's screen in place of every court, outside production (docs/PLANO.md F6, pronto 3: "in development, stand-in
 * pages and the test court"): OneJur's browser routes every request it makes there, so a run in development never
 * reaches a real court, whatever system its batch names. It answers as a court's own sign-in does (a login and a
 * password, then the court's code), a lawyer's panel, a filing in three screens (the lawsuit, its files, the court's
 * summary with "confirma?") and a receipt with a number of the year 2099 with its check digits, which no real lawsuit
 * carries. A password "recusada" is refused, and a code "000000" too, so both stops can be seen. Its planner reads these
 * screens by their headings, in place of the AI, which never sees them. Pure: the browser's route serves its pages.
 */

export const STAND_IN_REFUSED_PASSWORD = "recusada";
export const STAND_IN_REFUSED_CODE = "000000";

const html = (title: string, body: string) =>
  `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`;

const loginPage = (error: boolean, base: string) =>
  html(
    "Entrar",
    `<h1>Tribunal substituto do OneJur</h1>
    <form id="kc-form-login" action="${base}/sso/login-actions/authenticate" method="post">
      <label for="username">CPF</label><input id="username" name="username" type="text">
      <label for="password">Senha</label><input id="password" name="password" type="password">
      ${error ? '<span id="input-error" class="kc-feedback-text" aria-live="polite">Usuário ou senha inválidos.</span>' : ""}
      <input id="kc-login" name="login" type="submit" value="Entrar">
    </form>`,
  );

const codePage = (error: boolean, base: string) =>
  html(
    "Autenticação",
    `<form id="kc-otp-login-form" action="${base}/sso/login-actions/otp" method="post">
      <label for="otp">Código de autenticação</label><input id="otp" name="otp" type="text" autocomplete="off">
      ${error ? '<span id="input-error" class="kc-feedback-text" aria-live="polite">Código de autenticação inválido.</span>' : ""}
      <input id="kc-login" type="submit" value="Entrar">
    </form>`,
  );

const screens = (base: string): Record<string, string> => ({
  painel: html(
    "Tribunal substituto",
    `<h1>Painel do advogado</h1>
    <a id="lnkPeticaoInicial" href="${base}/tribunal?acao=processo">Petição inicial</a>`,
  ),
  processo: html(
    "Tribunal substituto",
    `<h1>Peticionamento (1 de 3) Informações do processo</h1>
    <form action="${base}/tribunal" method="get">
      <input type="hidden" name="acao" value="documentos">
      <label for="txtComarca">Comarca</label><input id="txtComarca" name="txtComarca" type="text">
      <label for="txtValorCausa">Valor da causa</label><input id="txtValorCausa" name="txtValorCausa" type="text">
      <label for="txtNomeAutor">Nome do autor</label><input id="txtNomeAutor" name="txtNomeAutor" type="text">
      <label for="txtCpfAutor">CPF do autor</label><input id="txtCpfAutor" name="txtCpfAutor" type="text">
      <label for="txtNomeReu">Nome do réu</label><input id="txtNomeReu" name="txtNomeReu" type="text">
      <button type="submit" id="btnProxima">Próxima</button>
    </form>`,
  ),
  documentos: html(
    "Tribunal substituto",
    `<h1>Peticionamento (2 de 3) Documentos</h1>
    <form action="${base}/tribunal?acao=resumo" method="post" enctype="multipart/form-data">
      <label for="arquivo">Petição inicial</label><input id="arquivo" name="arquivo" type="file">
      <button type="submit" id="btnFinalizar">Finalizar</button>
    </form>`,
  ),
  resumo: html(
    "Tribunal substituto",
    `<h1>Peticionamento (3 de 3) Resumo do ajuizamento</h1>
    <p>Confira os dados antes de confirmar.</p>
    <form action="${base}/tribunal" method="get" onsubmit="return confirm('Confirma o ajuizamento?')">
      <input type="hidden" name="acao" value="recibo">
      <button type="submit" id="btnConfirmar">Confirmar ajuizamento</button>
    </form>`,
  ),
});

/** A number of the year 2099 with its check digits, of a court of justice of the state (segment 8, court 09). */
export function standInNumber(sequence: number): string {
  const seq = String(sequence % 10_000_000).padStart(7, "0");
  const rest = `${seq}2099809` + "0001";
  const check = cnjCheckDigits(rest);
  const whole = `${seq}${check}20998090001`;
  return `${whole.slice(0, 7)}-${whole.slice(7, 9)}.${whole.slice(9, 13)}.${whole.slice(13, 14)}.${whole.slice(14, 16)}.${whole.slice(16)}`;
}

export type StandInAnswer = { status: number; html: string } | { redirect: string };

const fields = (body: string | null): Record<string, string> => Object.fromEntries(new URLSearchParams(body ?? ""));

/**
 * The stand-in court's answer to a request of OneJur's browser, whatever host it asked. `sequence` gives each receipt
 * its own number; `base` is where its pages are served (the app's own route), none for the browser's route, which
 * answers for every host. The browser's route turns a redirect into a page that moves on itself.
 */
export function standInCourtPage(
  method: string,
  url: URL,
  body: string | null,
  sequence: () => number,
  base = "",
): StandInAnswer {
  const at = base && url.pathname.startsWith(base) ? url.pathname.slice(base.length) || "/" : url.pathname;
  const page = (content: string) => ({ status: 200, html: content });
  if (at.startsWith("/sso/login-actions/authenticate") && method === "POST") {
    const given = fields(body);
    const ok =
      Boolean(given.username?.trim()) && Boolean(given.password) && given.password !== STAND_IN_REFUSED_PASSWORD;
    return page(ok ? codePage(false, base) : loginPage(true, base));
  }
  if (at.startsWith("/sso/login-actions/otp") && method === "POST") {
    const given = fields(body);
    const ok = /^\d{6}$/u.test(given.otp ?? "") && given.otp !== STAND_IN_REFUSED_CODE;
    return ok ? { redirect: `${base}/tribunal?acao=painel` } : page(codePage(true, base));
  }
  if (at === "/tribunal") {
    const acao = url.searchParams.get("acao") ?? "painel";
    if (acao === "recibo") {
      return page(
        html(
          "Tribunal substituto",
          `<h1>Processo distribuído</h1>
          <p>Processo ${standInNumber(sequence())} distribuído ao 1º Juizado Especial Cível do tribunal substituto</p>`,
        ),
      );
    }
    const screen = screens(base)[acao];
    if (screen) return page(screen);
  }
  // Any other address of any court opens its sign-in, as a court's start sends a person who is not signed in.
  return page(loginPage(false, base));
}

const target = (id: string) => `0|#${id}|0`;

/** The stand-in court's screens read by their headings, in place of the AI, with the facts of the lawsuit by name. */
export function standInPlan(input: PlanInput): ScreenPlan | null {
  const screen = input.tela[0];
  const heading = [screen?.title ?? "", ...(screen?.headings ?? [])].join(" ");
  const step = (tipo: ScreenPlan["tela"]["tipo"], acoes: PlanAction[]): ScreenPlan => ({
    tela: { tipo, titulo: screen?.headings[0] ?? heading },
    acoes,
    pronto: true,
    pergunta: "",
  });
  const has = (key: string) => input.fatos.some((f) => f.chave === key);
  const fill = (id: string, fato: string): PlanAction[] =>
    has(fato) ? [{ fazer: "preencher", alvo: target(id), fato }] : [];
  if (heading.includes("Painel")) return step("outra", [{ fazer: "clicar", alvo: target("lnkPeticaoInicial") }]);
  if (heading.includes("Informações do processo")) {
    return step("formulario", [
      ...fill("txtComarca", "processo.comarca"),
      ...fill("txtValorCausa", "processo.valor_causa"),
      ...fill("txtNomeAutor", "autor.1.nome"),
      ...fill("txtCpfAutor", "autor.1.cpf"),
      ...fill("txtNomeReu", "reu.1.nome"),
      { fazer: "clicar", alvo: target("btnProxima") },
    ]);
  }
  if (heading.includes("Documentos")) {
    const first = input.arquivos[0];
    return step("formulario", [
      ...(first ? [{ fazer: "anexar" as const, alvo: target("arquivo"), arquivo: first.posicao }] : []),
      { fazer: "clicar", alvo: target("btnFinalizar") },
    ]);
  }
  if (heading.includes("Resumo")) {
    return step("resumo", [{ fazer: "clicar", alvo: target("btnConfirmar"), envia: true }]);
  }
  if (heading.includes("distribuído")) return step("recibo", []);
  return null;
}
