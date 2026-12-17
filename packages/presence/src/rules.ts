import type { FindingGroup } from "@onejur/presence/types";

/**
 * What the diagnosis checks, in which order and with which fix. The order of
 * the report comes from here: the group first, then the rank in the group,
 * then how many pages a finding reaches. The sources of each are in
 * `sources.ts`. No size limit enters without a source: Google fixes none for
 * a title or a description. Ported from flyee.club's search-presence
 * (references/regras.json, checked on 2026-11-19, the speed on 2026-12-04).
 */

export const RULES_CHECKED_ON = "2026-11-19";

export const GROUPS: readonly { id: FindingGroup; label: string; counts: boolean }[] = [
  { id: "bloqueia", label: "O que impede de aparecer", counts: true },
  { id: "corrigir", label: "O que corrigir", counts: true },
  { id: "melhorar", label: "O que melhorar", counts: true },
  { id: "escolha", label: "Escolhas suas", counts: false },
];

export type CheckDefinition = {
  id: string;
  group: FindingGroup;
  rank: number;
  title: string;
  fix: string;
  sources: readonly string[];
};

export const CHECKS = [
  {
    id: "site_unreachable",
    group: "bloqueia",
    rank: 1,
    title: "O site não abre",
    fix: "Confira o endereço e se o site está no ar. Enquanto ele não abre, nenhum buscador lê as páginas.",
    sources: ["google-http-status"],
  },
  {
    id: "robots_unreachable",
    group: "bloqueia",
    rank: 2,
    title: "O robots.txt responde com erro do servidor",
    fix: "Faça o endereço /robots.txt responder com o arquivo, ou com 404 se o site não tem um. Enquanto ele dá erro de servidor, o Google para de rastrear o site e os outros robôs entendem que tudo está bloqueado.",
    sources: ["google-robots-txt", "rfc9309"],
  },
  {
    id: "googlebot_blocked",
    group: "bloqueia",
    rank: 3,
    title: "O robots.txt bloqueia o Google",
    fix: "Tire do robots.txt a regra que bloqueia essas páginas para o Googlebot, ou para todos os robôs com User-agent: *. Bloqueada, a página até pode aparecer sem descrição, mas o Google não lê o conteúdo dela.",
    sources: ["google-robots-txt", "google-block-indexing"],
  },
  {
    id: "error_status",
    group: "bloqueia",
    rank: 4,
    title: "A página responde com erro",
    fix: "Se a página existe, faça o servidor responder com ela (código 200). Se ela saiu do ar de propósito, tire os links e o sitemap que apontam para ela.",
    sources: ["google-http-status"],
  },
  {
    id: "noindex",
    group: "bloqueia",
    rank: 5,
    title: "A página pede para ficar fora do Google (noindex)",
    fix: "Se a página deve aparecer, tire o noindex da etiqueta robots ou do cabeçalho X-Robots-Tag. Se ela deve ficar de fora, tire-a do sitemap.",
    sources: ["google-robots-meta", "google-block-indexing"],
  },
  {
    id: "unavailable_after",
    group: "bloqueia",
    rank: 6,
    title: "A data de validade da página já passou (unavailable_after)",
    fix: "Tire a regra unavailable_after ou ponha uma data futura.",
    sources: ["google-robots-meta"],
  },
  {
    id: "canonical_elsewhere",
    group: "bloqueia",
    rank: 7,
    title: "A página pede ao Google para mostrar outro endereço no lugar dela",
    fix: "Se esta é a página certa, aponte o canonical para o próprio endereço dela. Se a outra é a certa, tire esta do sitemap e dos links internos.",
    sources: ["google-canonical"],
  },
  {
    id: "redirect_broken",
    group: "bloqueia",
    rank: 8,
    title: "O endereço não chega a uma página",
    fix: "Faça o endereço levar direto à página final, com um redirecionamento só.",
    sources: ["google-http-status"],
  },

  {
    id: "content_needs_js",
    group: "corrigir",
    rank: 1,
    title: "O conteúdo principal só aparece com JavaScript",
    fix: "Entregue o título e o texto principal já no HTML que o servidor manda (página gerada no servidor ou estática). O Google roda o JavaScript; os robôs de IA acompanhados no estudo da Vercel não rodam.",
    sources: ["google-javascript", "vercel-ai-crawlers", "criterio-app"],
  },
  {
    id: "not_https",
    group: "corrigir",
    rank: 2,
    title: "O site abre sem https",
    fix: "Ative o https na hospedagem e leve todo endereço http para o https com redirecionamento permanente (301).",
    sources: ["webdev-https", "google-page-experience"],
  },
  {
    id: "http_not_redirected",
    group: "corrigir",
    rank: 3,
    title: "O endereço com http não leva ao https",
    fix: "Configure na hospedagem um redirecionamento permanente (301) de todo endereço http para o mesmo endereço com https.",
    sources: ["webdev-https"],
  },
  {
    id: "soft_404",
    group: "corrigir",
    rank: 4,
    title: "Um endereço que não existe responde como se existisse",
    fix: "Faça o servidor responder 404 (ou 410) para endereço que não existe. Num site montado com JavaScript, leve o visitante a um endereço que responde 404 ou ponha noindex na página de erro.",
    sources: ["google-http-status", "google-javascript"],
  },
  {
    id: "title_missing",
    group: "corrigir",
    rank: 5,
    title: "Página sem título",
    fix: "Escreva um título (o elemento title) que diga o que a página tem. O Google não fixa um tamanho: o resultado corta o que não cabe na tela.",
    sources: ["google-title-links"],
  },
  {
    id: "title_repeated",
    group: "corrigir",
    rank: 6,
    title: "O mesmo título em mais de uma página",
    fix: "Dê a cada página um título próprio, que diga o que ela tem de diferente.",
    sources: ["google-title-links"],
  },
  {
    id: "description_repeated",
    group: "corrigir",
    rank: 7,
    title: "A mesma descrição em mais de uma página",
    fix: "Escreva uma descrição própria para cada página, ou tire a repetida: sem descrição, o Google monta o trecho com o conteúdo da página.",
    sources: ["google-snippets"],
  },
  {
    id: "canonical_conflict",
    group: "corrigir",
    rank: 8,
    title: "O canonical se contradiz",
    fix: "Deixe um canonical só, no HTML que o servidor manda, apontando para o endereço certo. O Google pede que o JavaScript não troque o canonical.",
    sources: ["google-canonical", "google-javascript"],
  },
  {
    id: "canonical_variant",
    group: "corrigir",
    rank: 9,
    title: "O canonical aponta para uma variação do próprio endereço",
    fix: "Escolha uma forma do endereço (com ou sem a barra no fim, com https) e use a mesma no canonical, no sitemap e nos links.",
    sources: ["google-canonical"],
  },
  {
    id: "jsonld_invalid",
    group: "corrigir",
    rank: 10,
    title: "Dados estruturados que não dá para ler",
    fix: "Corrija o bloco JSON-LD: ele precisa ser um JSON válido, com @context de schema.org e @type. Depois confira a página no Teste de pesquisa aprimorada do Google: https://search.google.com/test/rich-results",
    sources: ["google-structured-data-intro"],
  },
  {
    id: "images_without_alt",
    group: "corrigir",
    rank: 11,
    title: "Imagens sem texto alternativo",
    fix: 'Descreva no atributo alt cada imagem que informa algo; numa imagem só decorativa, use alt vazio (alt="").',
    sources: ["google-images", "wai-decorative"],
  },
  {
    id: "preview_missing",
    group: "corrigir",
    rank: 12,
    title: "A prévia do link sai sem título ou sem imagem",
    fix: "Acrescente as etiquetas og:title e og:image no topo da página, com o endereço completo da imagem em https.",
    sources: ["ogp"],
  },
  {
    id: "sitemap_problem",
    group: "corrigir",
    rank: 13,
    title: "O sitemap tem problema",
    fix: "Corrija o sitemap: endereços completos, até 50.000 por arquivo e só as páginas que devem aparecer no Google.",
    sources: ["google-sitemap-build"],
  },
  {
    id: "sitemap_redirects",
    group: "corrigir",
    rank: 14,
    title: "O sitemap lista endereços que levam a outro",
    fix: "Troque no sitemap cada endereço pelo endereço final da página.",
    sources: ["google-sitemap-build", "google-canonical"],
  },
  {
    id: "mixed_content",
    group: "corrigir",
    rank: 15,
    title: "Página com https carrega arquivos por http",
    fix: "Troque o http por https nos endereços das imagens, scripts e estilos da página.",
    sources: ["webdev-https"],
  },
  {
    id: "not_in_sitemap",
    group: "corrigir",
    rank: 16,
    title: "Página fora do sitemap",
    fix: "Acrescente a página ao sitemap, se ela deve aparecer no Google.",
    sources: ["google-sitemap-build"],
  },
  {
    id: "speed_poor",
    group: "corrigir",
    rank: 17,
    title: "Página lenta no teste de velocidade do Google",
    fix: "Comece pelo que o teste do Google aponta na evidência, na ordem, e meça de novo. O Google recomenda Core Web Vitals bons (LCP, INP e CLS) para ir bem na Busca. Os dados reais cobrem os 28 dias anteriores à medição, então uma correção entra neles conforme chegam visitas novas; o teste de laboratório mostra a mudança na hora.",
    sources: ["google-core-web-vitals", "pagespeed-about", "lighthouse-scoring"],
  },

  {
    id: "description_missing",
    group: "melhorar",
    rank: 1,
    title: "Página sem descrição",
    fix: "Escreva uma descrição (meta description) que resuma a página. Ela é opcional: sem ela, o Google tira o trecho do texto da página.",
    sources: ["google-snippets"],
  },
  {
    id: "home_identity",
    group: "melhorar",
    rank: 2,
    title: "A página inicial não diz ao Google quem é o escritório",
    fix: "Acrescente na página inicial os dados estruturados Organization, ou LegalService, com o nome, o logo e o endereço do site, e WebSite, com o nome do site. O Google usa o primeiro para os dados do escritório e o logo, e o segundo para o nome do site no resultado.",
    sources: ["google-organization", "google-site-names", "google-gallery"],
  },
  {
    id: "answer_not_on_top",
    group: "melhorar",
    rank: 3,
    title: "A página responde a uma pergunta, mas a resposta não vem logo abaixo do título",
    fix: "Logo abaixo do título, escreva num parágrafo a resposta direta, e deixe os detalhes para depois. Escreva para quem lê, sem picar o texto para IA.",
    sources: ["criterio-citavel", "google-ai-features"],
  },
  {
    id: "questions_without_answer",
    group: "melhorar",
    rank: 4,
    title: "Subtítulos em forma de pergunta sem resposta logo abaixo",
    fix: "Logo abaixo de cada subtítulo que pergunta, responda num parágrafo curto ou numa lista.",
    sources: ["criterio-citavel"],
  },
  {
    id: "byline_missing",
    group: "melhorar",
    rank: 5,
    title: "Artigo sem data ou sem autor",
    fix: "Mostre na página a data, com 'Publicado em' ou 'Atualizado em', e quem escreveu, e repita nos dados estruturados (datePublished, dateModified e author).",
    sources: ["google-byline-dates", "google-helpful-content"],
  },
  {
    id: "h1_missing",
    group: "melhorar",
    rank: 6,
    title: "Página sem título principal (h1)",
    fix: "Marque o título do conteúdo da página como h1. Para o Google a ordem dos títulos não pesa; para quem navega com leitor de tela, o h1 diz onde começa o conteúdo.",
    sources: ["wai-headings", "google-seo-starter"],
  },
  {
    id: "h1_multiple",
    group: "melhorar",
    rank: 7,
    title: "Mais de um título principal (h1)",
    fix: "Deixe como h1 só o título do conteúdo e passe os outros para h2. O HTML aceita mais de um h1, e o Google não exige um só.",
    sources: ["wai-headings", "google-seo-starter"],
  },
  {
    id: "heading_skips",
    group: "melhorar",
    rank: 8,
    title: "Títulos que pulam nível",
    fix: "Depois de um h2, use h3, nunca h4 direto. Isso ajuda quem navega pelos títulos; para o Google a ordem não pesa.",
    sources: ["wai-headings", "google-seo-starter"],
  },
  {
    id: "preview_incomplete",
    group: "melhorar",
    rank: 9,
    title: "Faltam etiquetas da prévia",
    fix: "Acrescente og:type e og:url, que o protocolo Open Graph pede junto com o título e a imagem.",
    sources: ["ogp"],
  },
  {
    id: "canonical_relative",
    group: "melhorar",
    rank: 10,
    title: "Canonical com endereço relativo",
    fix: "Escreva o canonical com o endereço completo, começando por https://.",
    sources: ["google-canonical"],
  },
  {
    id: "sitemap_missing",
    group: "melhorar",
    rank: 11,
    title: "Nenhum sitemap encontrado",
    fix: "Publique um sitemap e cite-o no robots.txt. Um site pequeno (umas 500 páginas ou menos) e bem ligado por links pode não precisar, diz o Google.",
    sources: ["google-sitemap-overview", "google-sitemap-build"],
  },
  {
    id: "sitemap_not_in_robots",
    group: "melhorar",
    rank: 12,
    title: "O robots.txt não diz onde está o sitemap",
    fix: "Acrescente ao robots.txt a linha Sitemap: com o endereço completo do sitemap, ou envie o sitemap no Search Console.",
    sources: ["google-sitemap-build"],
  },
  {
    id: "robots_is_html",
    group: "melhorar",
    rank: 13,
    title: "O robots.txt devolve uma página",
    fix: "Publique um robots.txt de verdade, em texto puro, ou faça o endereço responder 404. Hoje nenhuma regra dele vale.",
    sources: ["google-robots-txt"],
  },
  {
    id: "speed_needs_improvement",
    group: "melhorar",
    rank: 14,
    title: "Velocidade a melhorar no teste do Google",
    fix: "Comece pelo que o teste do Google aponta na evidência e meça de novo. O Google recomenda Core Web Vitals bons (LCP, INP e CLS) para ir bem na Busca.",
    sources: ["google-core-web-vitals", "pagespeed-about", "lighthouse-scoring"],
  },

  {
    id: "ai_search_blocked",
    group: "escolha",
    rank: 1,
    title: "Robôs de busca de IA bloqueados",
    fix: "Se você quer aparecer nas respostas dessas IAs, libere esses robôs no robots.txt. Bloquear é escolha sua.",
    sources: ["openai-bots", "anthropic-bots", "perplexity-bots", "apple-bots", "meta-bots"],
  },
  {
    id: "ai_user_blocked",
    group: "escolha",
    rank: 2,
    title: "Leitores a pedido bloqueados",
    fix: "Se você quer que as IAs abram a página quando alguém pede, libere esses leitores no robots.txt. Alguns fornecedores dizem que o robots.txt pode não valer para eles.",
    sources: ["openai-bots", "anthropic-bots", "perplexity-bots", "meta-bots"],
  },
  {
    id: "nosnippet",
    group: "escolha",
    rank: 3,
    title: "Página sem trecho no Google (nosnippet)",
    fix: "Se você quer que a página entre nas respostas com IA do Google, tire o nosnippet ou o max-snippet:0. O Google só usa como link de apoio a página que pode mostrar trecho.",
    sources: ["google-ai-features", "google-robots-meta"],
  },
  {
    id: "preview_bot_blocked",
    group: "escolha",
    rank: 4,
    title: "Robô da prévia de links bloqueado",
    fix: "Libere o facebookexternalhit no robots.txt para o WhatsApp, o Instagram e o Facebook montarem a prévia do link.",
    sources: ["meta-bots"],
  },
  {
    id: "ai_training_blocked",
    group: "escolha",
    rank: 5,
    title: "Robôs de treino bloqueados",
    fix: "Nada a fazer, se foi de propósito. Cada fornecedor separa o robô de treino do robô de busca, e bloquear um não bloqueia o outro.",
    sources: ["openai-bots", "anthropic-bots", "google-crawlers", "apple-bots", "meta-bots"],
  },
] as const satisfies readonly CheckDefinition[];

export type CheckId = (typeof CHECKS)[number]["id"];

const BY_ID = new Map<string, CheckDefinition>(CHECKS.map((check) => [check.id, check]));

/** A check by its id. Throws for an id the catalog does not have: a check without its rule is a bug. */
export function checkOf(id: CheckId): CheckDefinition {
  const found = BY_ID.get(id);
  if (!found) throw new Error(`check without a rule: ${id}`);
  return found;
}

/**
 * The structured-data types that say who the site's owner is, on the home
 * page (sources `google-organization`, `google-site-names`, `google-gallery`):
 * an organization (a law firm's own types, LegalService and Attorney, among
 * the local businesses) and the WebSite that names the site.
 */
export const IDENTITY_TYPES = {
  organization: [
    "Organization",
    "Corporation",
    "OnlineStore",
    "OnlineBusiness",
    "NGO",
    "EducationalOrganization",
    "MedicalOrganization",
    "SportsOrganization",
    "GovernmentOrganization",
    "NewsMediaOrganization",
    "LocalBusiness",
    "ProfessionalService",
    "LegalService",
    "Attorney",
    "Notary",
    "AccountingService",
    "FinancialService",
    "InsuranceAgency",
    "RealEstateAgent",
  ],
  website: ["WebSite"],
} as const;

export const RICH_RESULTS_TEST = "https://search.google.com/test/rich-results";
