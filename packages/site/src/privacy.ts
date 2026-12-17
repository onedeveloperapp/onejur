/**
 * The privacy page of the firm's site: written by code from the firm's own data, never by OneJur's AI, since it states
 * what the site does and does not do. It is OneJur's model, and the firm reads it before publishing (the screen says so).
 *
 * What it says matches what the site is: no form, no cookie, no tracker (the operator's decision of 2026-12-07); the
 * WhatsApp button opens a conversation the person starts; a candidate applies on the vacancy's own page, with its
 * own acceptance; and the server keeps the access records the Marco Civil da Internet asks of a site.
 */

import type { ContentBlock, PageContent, SiteFacts } from "@onejur/site/types";

export function privacyContent(facts: SiteFacts): PageContent {
  const firm = facts.firm.name;
  const contact = facts.firm.email ?? facts.firm.phone;
  const identity = [facts.firm.cnpj ? `CNPJ ${facts.firm.cnpj}` : null, facts.firm.address].filter(Boolean).join(", ");
  const blocks: ContentBlock[] = [
    {
      key: "quem",
      kind: "text",
      heading: "Quem cuida dos seus dados",
      paragraphs: [
        `${firm}${identity ? ` (${identity})` : ""} é quem decide como os dados de quem fala com o escritório são tratados.`,
        contact
          ? `Para qualquer pedido sobre os seus dados, o contato é ${contact}.`
          : "Para qualquer pedido sobre os seus dados, fale com o escritório pelos contatos desta página.",
      ],
    },
    {
      key: "site",
      kind: "text",
      heading: "O que este site guarda",
      paragraphs: [
        "Este site não tem formulário, não grava cookies e não usa ferramentas de rastreamento ou de publicidade.",
        "O servidor que publica o site guarda os registros de acesso que o Marco Civil da Internet exige (endereço IP, data, hora e página), em sigilo e pelo prazo da lei, e não os usa para outra finalidade.",
      ],
    },
  ];
  if (facts.whatsapp.number)
    blocks.push({
      key: "whatsapp",
      kind: "text",
      heading: "Quando você fala com o escritório pelo WhatsApp",
      paragraphs: [
        "O botão do WhatsApp abre uma conversa que você começa. O escritório usa o seu nome, o seu número e o que você contar para responder e, se for o caso, avaliar o seu pedido e preparar um contrato (Lei Geral de Proteção de Dados, art. 7º, V).",
        "O escritório usa um sistema de gestão que trata esses dados em seu nome e sob as suas instruções.",
      ],
    });
  if (facts.vacancies.length > 0)
    blocks.push({
      key: "vagas",
      kind: "text",
      heading: "Quando você se candidata a uma vaga",
      paragraphs: [
        "A candidatura é feita na página da vaga, que explica, antes do envio, como o currículo é lido e por quanto tempo fica guardado.",
      ],
    });
  blocks.push({
    key: "direitos",
    kind: "text",
    heading: "Os seus direitos",
    paragraphs: [
      "Você pode pedir a confirmação de que o escritório trata dados seus, o acesso a eles, a correção, a eliminação dos que não forem mais necessários e as demais medidas do art. 18 da Lei Geral de Proteção de Dados. Também pode reclamar à Autoridade Nacional de Proteção de Dados.",
    ],
  });
  return {
    heading: "Privacidade",
    lead: `Como o ${firm} trata os dados de quem visita este site ou fala com o escritório.`,
    blocks,
    summary: null,
  };
}
