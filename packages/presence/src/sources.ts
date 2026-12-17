/**
 * Where each rule comes from: the pages read, with the day they were read.
 * What has no outside source is marked as a criterion of the app, with where
 * the method came from. No AI publishes a rule of citation: the checks only
 * point to objective signs and never promise a place in an answer. Ported
 * from flyee.club's search-presence (references/fontes.json).
 */

export const SOURCES_CHECKED_ON = "2026-11-19";

export type Source = {
  id: string;
  /** What the source says that a rule relies on, in pt-BR. */
  what: string;
  /** Null for the app's own criteria and observations. */
  url: string | null;
  published?: string;
  updated?: string;
  checkedOn: string;
};

export const SOURCES: readonly Source[] = [
  {
    id: "rfc9309",
    what: "Robots Exclusion Protocol: grupos por robô, a regra mais longa vence, allow vence no empate, 4xx libera tudo, 5xx bloqueia tudo, ler ao menos 500 KiB, /robots.txt sempre liberado",
    url: "https://www.rfc-editor.org/rfc/rfc9309.html",
    published: "2022-09",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-robots-txt",
    what: "Como o Google lê o robots.txt: o grupo mais específico substitui o grupo *, a regra mais longa vence e no conflito a menos restritiva; 4xx (menos 429) vale como sem arquivo; 5xx para o rastreio por 12 horas e depois usa a cópia guardada por até 30 dias; até 500 KiB; ao menos cinco redirecionamentos; o caminho diferencia maiúsculas",
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-robots-meta",
    what: "noindex e none tiram a página do resultado; name robots vale para todos, googlebot só para o Google; X-Robots-Tag aceita as mesmas regras; as regras só são lidas se o robô pode acessar a página; unavailable_after; nosnippet e max-snippet",
    url: "https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-block-indexing",
    what: "O noindex só funciona se o robots.txt não bloquear a página; bloqueada, ela ainda pode aparecer no resultado",
    url: "https://developers.google.com/search/docs/crawling-indexing/block-indexing",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-canonical",
    what: "O canonical é um sinal forte; use endereço completo; o sitemap sugere as canônicas; não use técnicas que se contradizem; o JavaScript não deve trocar o canonical do HTML",
    url: "https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-sitemap-overview",
    what: "Um site pequeno, de uns 500 páginas ou menos, bem ligado por links a partir da página inicial, pode não precisar de sitemap",
    url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-sitemap-build",
    what: "Até 50 MB ou 50.000 endereços por sitemap; endereços completos; o Google ignora priority e changefreq; inclua as páginas que devem aparecer; a linha Sitemap no robots.txt ou o envio no Search Console",
    url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-http-status",
    what: "Os robôs do Google seguem até 10 redirecionamentos; 404 e 410 tiram o endereço do índice; 5xx e 429 reduzem o rastreio; página vazia ou de erro com código 2xx aparece como soft 404 no Search Console",
    url: "https://developers.google.com/search/docs/crawling-indexing/http-network-errors",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-javascript",
    what: "O Google renderiza a página num Chromium sem janela; com noindex pode pular a renderização; o JavaScript não deve trocar o canonical do HTML; num site montado com JavaScript, evite soft 404 com redirecionamento para um 404 ou noindex na página de erro; título e descrição podem vir do JavaScript",
    url: "https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-title-links",
    what: "Toda página com um title; não há limite de tamanho, o resultado corta o que não cabe na tela; texto próprio para cada página",
    url: "https://developers.google.com/search/docs/appearance/title-link",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-snippets",
    what: "Descrição própria para cada página; descrições iguais em todas as páginas não ajudam; não há limite de tamanho; o trecho sai principalmente do conteúdo da página",
    url: "https://developers.google.com/search/docs/appearance/snippet",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-seo-starter",
    what: "Para a Busca do Google a ordem dos títulos não importa, para leitores de tela sim; o tamanho do texto sozinho não pesa",
    url: "https://developers.google.com/search/docs/fundamentals/seo-starter-guide",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-images",
    what: "O Google usa o texto alternativo junto com a visão computacional e o conteúdo da página; o texto alternativo também dá acesso a quem não vê a imagem",
    url: "https://developers.google.com/search/docs/appearance/google-images",
    checkedOn: "2026-11-19",
  },
  {
    id: "wai-headings",
    what: "O título mais importante é o de nível 1; pular níveis confunde e deve ser evitado; voltar níveis ao fechar uma subseção pode",
    url: "https://www.w3.org/WAI/tutorials/page-structure/headings/",
    updated: "2017-05-04",
    checkedOn: "2026-11-19",
  },
  {
    id: "wai-decorative",
    what: "Imagem só decorativa leva alt vazio; sem o atributo alt, alguns leitores de tela leem o nome do arquivo",
    url: "https://www.w3.org/WAI/tutorials/images/decorative/",
    checkedOn: "2026-11-19",
  },
  {
    id: "ogp",
    what: "O protocolo Open Graph pede quatro etiquetas em toda página: og:title, og:type, og:image e og:url; og:description é opcional",
    url: "https://ogp.me/",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-structured-data-intro",
    what: "O Google lê JSON-LD, microdados e RDFa e recomenda JSON-LD; não marque o que não está visível; o Teste de pesquisa aprimorada confere a marcação",
    url: "https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-gallery",
    what: "Os 25 recursos de dados estruturados que a Busca do Google mostra em 2026-11-19: artigo, breadcrumb, carrossel, lista de cursos, conjunto de dados, fórum, perguntas de estudo, nota de empregador, evento, metadados de imagem, vaga, empresa local, resolução de matemática, filme, organização, produto, perfil, perguntas e respostas, receita, avaliação, aplicativo, leitura em voz alta, conteúdo pago, aluguel de temporada e vídeo",
    url: "https://developers.google.com/search/docs/appearance/structured-data/search-gallery",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-updates",
    what: "O resultado de FAQ deixou de aparecer a partir de 2026-05-07 (documentação removida em 2026-06-15); HowTo saiu em 2023-09-14; problemas de prática em 2026-01-06; informações de curso, salário estimado, vídeo de aprendizado e anúncio de veículo em 2025-09-09; anúncio especial em 2025-07-31; verificação de fatos anunciada como em retirada em 2025-06-12",
    url: "https://developers.google.com/search/updates",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-sitelinks-search-box",
    what: "A caixa de busca nos resultados saiu a partir de 2024-11-21; o WebSite continua valendo para o nome do site; não é preciso tirar a marcação",
    url: "https://developers.google.com/search/blog/2024/10/sitelinks-search-box",
    published: "2024-10-21",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-organization",
    what: "Organization na página inicial ajuda o Google a entender os dados da empresa e a escolher o logo; nenhuma propriedade é obrigatória",
    url: "https://developers.google.com/search/docs/appearance/structured-data/organization",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-site-names",
    what: "O nome do site no resultado é automático; WebSite na página inicial do domínio indica a preferência",
    url: "https://developers.google.com/search/docs/appearance/site-names",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-ai-features",
    what: "AI Overviews e AI Mode não pedem arquivo, marcação ou dado estruturado especial; a página precisa estar no índice e poder mostrar trecho; nosnippet, data-nosnippet, max-snippet e noindex limitam o uso; o dado estruturado deve bater com o texto visível",
    url: "https://developers.google.com/search/docs/appearance/ai-features",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-crawlers",
    what: "Googlebot segue o robots.txt e alimenta a Busca; Google-Extended é só uma palavra do robots.txt, sem robô próprio, que decide o uso no treino dos próximos Gemini e nas respostas fundamentadas do Gemini, sem mudar a Busca do Google",
    url: "https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-byline-dates",
    what: "Mostre a data na página, com 'Publicado' ou 'Atualizado', e use datePublished e dateModified",
    url: "https://developers.google.com/search/docs/appearance/publication-dates",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-helpful-content",
    what: "Deixe claro quem escreveu: assinatura onde o leitor espera, com informação sobre o autor",
    url: "https://developers.google.com/search/docs/fundamentals/creating-helpful-content",
    checkedOn: "2026-11-19",
  },
  {
    id: "google-page-experience",
    what: "Entre as perguntas da experiência na página: as páginas são servidas de forma segura?",
    url: "https://developers.google.com/search/docs/appearance/page-experience",
    checkedOn: "2026-11-19",
  },
  {
    id: "webdev-https",
    what: "O Google usa o https como indicador positivo de qualidade; leve o http para o https com redirecionamento permanente (301); o navegador avisa quando uma página segura carrega arquivo inseguro",
    url: "https://web.dev/enable-https/",
    checkedOn: "2026-11-19",
  },
  {
    id: "openai-bots",
    what: "OAI-SearchBot põe o site nas respostas de busca do ChatGPT; bloqueado, o site não aparece nelas e pode aparecer só como link de navegação. GPTBot coleta para o treino. ChatGPT-User lê a pedido de quem usa, e o robots.txt pode não valer para ele",
    url: "https://developers.openai.com/api/docs/bots",
    checkedOn: "2026-11-19",
  },
  {
    id: "anthropic-bots",
    what: "ClaudeBot coleta para o treino; Claude-User lê a pedido de quem usa; Claude-SearchBot indexa para a busca. Os robôs da Anthropic seguem o robots.txt; bloquear o de busca ou o de pedido pode reduzir a presença do site nas respostas",
    url: "https://privacy.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler",
    checkedOn: "2026-11-19",
  },
  {
    id: "perplexity-bots",
    what: "PerplexityBot mostra e linka sites nos resultados do Perplexity e não coleta para treino; Perplexity-User lê a pedido de quem usa e geralmente ignora o robots.txt",
    url: "https://docs.perplexity.ai/docs/resources/perplexity-crawlers",
    checkedOn: "2026-11-19",
  },
  {
    id: "apple-bots",
    what: "Applebot alimenta a busca da Siri, do Spotlight e do Safari e segue as regras do Googlebot quando o robots.txt não fala dele; Applebot-Extended não rastreia e decide o uso no treino dos modelos da Apple, sem tirar o site da busca",
    url: "https://support.apple.com/en-us/119829",
    checkedOn: "2026-11-19",
  },
  {
    id: "meta-bots",
    what: "meta-webindexer melhora a busca da Meta AI e ajuda a citar o site; meta-externalagent coleta para treino e para indexar conteúdo; meta-externalfetcher lê a pedido e pode não seguir o robots.txt; facebookexternalhit lê o site compartilhado nos apps da Meta para montar a prévia",
    url: "https://developers.facebook.com/docs/sharing/webmasters/web-crawlers",
    checkedOn: "2026-11-19",
  },
  {
    id: "vercel-ai-crawlers",
    what: "Estudo da Vercel na rede dela, publicado em 2024-12-17: nenhum dos grandes robôs de IA acompanhados roda JavaScript (os da OpenAI, o ClaudeBot, o PerplexityBot e outros); o Gemini, pela estrutura do Googlebot, e o Applebot rodam. É observação de um fornecedor, não documentação de cada robô",
    url: "https://vercel.com/blog/the-rise-of-the-ai-crawler",
    published: "2024-12-17",
    checkedOn: "2026-11-19",
  },
  {
    id: "llmstxt",
    what: "O llms.txt é uma proposta de 2024-09-03 (Jeremy Howard), não um padrão; o único elemento obrigatório é o título com #; o Google diz que não precisa de arquivo novo para as respostas com IA dele",
    url: "https://llmstxt.org/",
    published: "2024-09-03",
    checkedOn: "2026-11-19",
  },
  {
    id: "pagespeed-api",
    what: "A API do PageSpeed Insights, versão 5: um GET em https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed com url (obrigatório), strategy (DESKTOP ou MOBILE; sem ela, vale o computador), category (sem ela, só Performance) e locale. A resposta traz loadingExperience (os dados reais da página), originLoadingExperience (os do site todo), lighthouseResult (o teste de laboratório) e analysisUTCTimestamp; origin_fallback diz quando o dado da página é o do site todo",
    url: "https://developers.google.com/speed/docs/insights/rest/v5/pagespeedapi/runpagespeed",
    checkedOn: "2026-12-04",
  },
  {
    id: "pagespeed-get-started",
    what: "A API devolve os dados reais do Chrome UX Report e o teste de laboratório do Lighthouse. O Google diz que planeja tirar dela os dados reais e recomenda a API do CrUX no lugar. O resumo da página diz que a API funciona com ou sem chave e que a chave é recomendada para consultas frequentes e automáticas; a chave vai no parâmetro key. A página não dá número de cota",
    url: "https://developers.google.com/speed/docs/insights/v5/get-started",
    updated: "2025-08-28",
    checkedOn: "2026-12-04",
  },
  {
    id: "pagespeed-about",
    what: "O PageSpeed Insights mostra os dados reais de quem usa o Chrome (CrUX) dos 28 dias anteriores, no percentil 75, e usa os do site todo quando a página não tem visitas suficientes. Bom, precisa melhorar e ruim: LCP até 2500 ms, até 4000 ms e acima disso; INP até 200 ms, até 500 ms e acima disso; CLS até 0,1, até 0,25 e acima disso. Passa na avaliação dos Core Web Vitals quem tem os três bons; sem dados de INP, bastam LCP e CLS bons; sem LCP ou CLS, não há avaliação. O laboratório simula um aparelho intermediário numa rede móvel; nota de 90 a 100 é boa, de 50 a 89 precisa melhorar e abaixo de 50 é ruim",
    url: "https://developers.google.com/speed/docs/insights/v5/about",
    updated: "2024-10-21",
    checkedOn: "2026-12-04",
  },
  {
    id: "lighthouse-scoring",
    what: "A nota de desempenho do Lighthouse é a média ponderada das notas das métricas, e as duas usam as mesmas faixas: de 0 a 49 ruim, de 50 a 89 precisa melhorar, de 90 a 100 boa. A nota varia de uma medição para outra mesmo sem mudança na página",
    url: "https://developer.chrome.com/docs/lighthouse/performance/performance-scoring",
    updated: "2019-09-19",
    checkedOn: "2026-12-04",
  },
  {
    id: "google-core-web-vitals",
    what: "O Google recomenda Core Web Vitals bons para ir bem na Busca e diz que isso se alinha ao que os sistemas de classificação dele querem premiar. As três métricas: LCP (carregamento), INP (resposta ao toque ou clique) e CLS (estabilidade visual)",
    url: "https://developers.google.com/search/docs/appearance/core-web-vitals",
    updated: "2025-12-10",
    checkedOn: "2026-12-04",
  },
  {
    id: "google-psi-crux-codelab",
    what: "Codelab do Google sobre a API: loadingExperience traz cada Core Web Vital do endereço e do tipo de aparelho pedidos; percentile é o percentil 75; um loadingExperience vazio quer dizer que a página não tem dados suficientes, e originLoadingExperience traz os do site todo",
    url: "https://developers.google.com/codelabs/chrome-web-vitals-psi-crux",
    checkedOn: "2026-12-04",
  },
  {
    id: "google-site-kit-psi",
    what: "O Site Kit, plugin do Google para WordPress (Apache 2.0), lê da resposta da API as chaves LARGEST_CONTENTFUL_PAINT_MS, INTERACTION_TO_NEXT_PAINT e CUMULATIVE_LAYOUT_SHIFT_SCORE e divide por 100 o percentile do CLS, que a API devolve multiplicado por 100; a documentação da API não diz isso",
    url: "https://github.com/google/site-kit-wp/blob/develop/assets/js/modules/pagespeed-insights/components/common/reportMetrics.ts",
    checkedOn: "2026-12-04",
  },
  {
    id: "observado-pagespeed-sem-chave",
    what: "Observação do app em 2026-12-04: duas chamadas sem chave à API, feitas de um computador, voltaram 429 RESOURCE_EXHAUSTED, com o limite diário de uso sem chave em 0. Por isso o app tenta sem chave, como a documentação permite, e segue sem a velocidade quando o Google recusa",
    url: null,
    checkedOn: "2026-12-04",
  },
  {
    id: "criterio-citavel",
    what: "Critério do app, sem fonte externa e sem medição própria: uma página que responde a uma pergunta traz a resposta logo abaixo do título, e cada subtítulo em forma de pergunta traz a resposta logo abaixo dele. Ideia de método do repositório marketingskills (MIT); nenhuma IA publica uma regra de citação, e o Google pede para não picar o texto para IA",
    url: null,
    checkedOn: "2026-11-19",
  },
  {
    id: "criterio-app",
    what: "Critério do app, sem fonte externa: quantas páginas ler, quanto esperar por cada uma e quantos bytes guardar dela, quantas medir no teste de velocidade do Google e quanto esperar por ele, a ordem do que esse teste aponta, o que conta como pergunta e como artigo, e o que conta como página que o JavaScript monta inteira (um elemento vazio onde um framework monta a página, ou um aviso para ligar o JavaScript, com pouco texto e nenhum h1). Servem para a conferência terminar a tempo, não são regra de mercado",
    url: null,
    checkedOn: "2026-12-04",
  },
];

const BY_ID = new Map(SOURCES.map((source) => [source.id, source]));

/** A source by its id, or undefined. */
export function sourceOf(id: string): Source | undefined {
  return BY_ID.get(id);
}
