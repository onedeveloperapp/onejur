// The pages that need a session (the interceptor, src/proxy.ts): every page of the logged area (casca), the operator's
// console, and the steps of the door a person takes signed in (the start, the second factor, its challenge). The site
// and the other pages of (link) pass, and so does the kit's page, which answers only where KIT_PAGE=on and draws
// invented data. A page listed here that is opened with no session goes to sign in with `next=` naming it, so the
// person comes back to it; logged.test.ts holds every folder of (casca) and the console to this list.
export const LOGGED =
  /^\/(inicio|espera|casos|pessoas|atendimento|agenda|prazos|publicacoes|protocolo|aprovacoes|biblioteca|trabalho-do-onejur|financeiro|tarefas|marketing|numeros|controladoria|equipe|configurar|settings|assinatura|admin|comecar|aceite|fator|entrar\/fator)(\/|$)/u;
