import type { CrawlerPurpose } from "@onejur/presence/types";

/**
 * The crawlers looked for in robots.txt, by the use each vendor documents (the
 * source of each is in `sources.ts`), checked on 2026-11-19. Blocking an AI
 * crawler is the site owner's choice and never an error by itself. Googlebot
 * is in the table only to show where Google's AI answers come from; a block of
 * it is a finding of Google's. Ported from flyee.club's search-presence
 * (references/robos.json).
 */

export const BOTS_CHECKED_ON = "2026-11-19";

export const PURPOSES: Record<CrawlerPurpose, string> = {
  google: "Busca do Google, inclusive AI Overviews e AI Mode",
  search: "busca e citação: põe o site nas respostas de busca da IA, com link",
  user: "leitura a pedido: abre a página quando alguém pede à IA",
  training: "treino: o conteúdo pode entrar no treino dos modelos",
  preview: "prévia de link: lê a página quando alguém compartilha o endereço",
};

export type Crawler = {
  /** The product token robots.txt names it by. */
  token: string;
  short: string;
  vendor: string;
  product: string;
  purpose: CrawlerPurpose;
  /** The vendor says robots.txt may not apply to it, because the read starts with someone's request. */
  robotsMayNotApply?: boolean;
  /** The crawler whose group it follows when robots.txt does not name it (Applebot follows Googlebot's). */
  fallback?: string;
  /** The id of its source in `sources.ts`. */
  source: string;
  /** What a block of it means, by its vendor's documentation. */
  ifBlocked: string;
};

export const AI_CRAWLERS: readonly Crawler[] = [
  {
    token: "Googlebot",
    short: "Google",
    vendor: "Google",
    product: "Busca do Google",
    purpose: "google",
    source: "google-ai-features",
    ifBlocked: "a página não é lida pela Busca do Google nem entra nas respostas com IA dela",
  },
  {
    token: "OAI-SearchBot",
    short: "ChatGPT",
    vendor: "OpenAI",
    product: "ChatGPT",
    purpose: "search",
    source: "openai-bots",
    ifBlocked: "o site não aparece nas respostas de busca do ChatGPT; pode aparecer só como link de navegação",
  },
  {
    token: "ChatGPT-User",
    short: "ChatGPT",
    vendor: "OpenAI",
    product: "ChatGPT",
    purpose: "user",
    robotsMayNotApply: true,
    source: "openai-bots",
    ifBlocked: "a OpenAI diz que o robots.txt pode não valer para ele, porque a leitura parte do pedido de alguém",
  },
  {
    token: "GPTBot",
    short: "ChatGPT",
    vendor: "OpenAI",
    product: "ChatGPT",
    purpose: "training",
    source: "openai-bots",
    ifBlocked: "o conteúdo não deve entrar no treino dos modelos da OpenAI",
  },
  {
    token: "Claude-SearchBot",
    short: "Claude",
    vendor: "Anthropic",
    product: "Claude",
    purpose: "search",
    source: "anthropic-bots",
    ifBlocked: "a Anthropic diz que isso pode reduzir a presença do site nas respostas de busca do Claude",
  },
  {
    token: "Claude-User",
    short: "Claude",
    vendor: "Anthropic",
    product: "Claude",
    purpose: "user",
    source: "anthropic-bots",
    ifBlocked:
      "o Claude deixa de abrir a página quando alguém pede, o que pode reduzir a presença do site nas buscas feitas a pedido",
  },
  {
    token: "ClaudeBot",
    short: "Claude",
    vendor: "Anthropic",
    product: "Claude",
    purpose: "training",
    source: "anthropic-bots",
    ifBlocked: "o conteúdo futuro do site fica fora do treino dos modelos da Anthropic",
  },
  {
    token: "PerplexityBot",
    short: "Perplexity",
    vendor: "Perplexity",
    product: "Perplexity",
    purpose: "search",
    source: "perplexity-bots",
    ifBlocked: "o site fica fora dos resultados do Perplexity, que pede esse robô liberado para mostrar o site",
  },
  {
    token: "Perplexity-User",
    short: "Perplexity",
    vendor: "Perplexity",
    product: "Perplexity",
    purpose: "user",
    robotsMayNotApply: true,
    source: "perplexity-bots",
    ifBlocked:
      "o Perplexity diz que esse leitor geralmente ignora o robots.txt, porque a leitura parte do pedido de alguém",
  },
  {
    token: "Google-Extended",
    short: "Gemini",
    vendor: "Google",
    product: "Gemini",
    purpose: "training",
    source: "google-crawlers",
    ifBlocked:
      "o conteúdo fica fora do treino dos próximos Gemini e das respostas fundamentadas do Gemini; a Busca do Google não muda",
  },
  {
    token: "Applebot",
    short: "Apple",
    vendor: "Apple",
    product: "Siri, Spotlight e Safari",
    purpose: "search",
    fallback: "Googlebot",
    source: "apple-bots",
    ifBlocked: "o site fica fora das buscas da Siri, do Spotlight e do Safari",
  },
  {
    token: "Applebot-Extended",
    short: "Apple",
    vendor: "Apple",
    product: "modelos da Apple",
    purpose: "training",
    source: "apple-bots",
    ifBlocked: "o conteúdo fica fora do treino dos modelos da Apple; o site continua nas buscas da Apple",
  },
  {
    token: "meta-webindexer",
    short: "Meta AI",
    vendor: "Meta",
    product: "Meta AI",
    purpose: "search",
    source: "meta-bots",
    ifBlocked: "a Meta AI deixa de ler o site para citar e linkar nas respostas",
  },
  {
    token: "meta-externalfetcher",
    short: "Meta AI",
    vendor: "Meta",
    product: "Meta AI",
    purpose: "user",
    robotsMayNotApply: true,
    source: "meta-bots",
    ifBlocked: "a Meta diz que esse leitor pode não seguir o robots.txt",
  },
  {
    token: "meta-externalagent",
    short: "Meta AI",
    vendor: "Meta",
    product: "Meta AI",
    purpose: "training",
    source: "meta-bots",
    ifBlocked: "o conteúdo fica fora do treino e da indexação direta da Meta",
  },
  {
    token: "facebookexternalhit",
    short: "WhatsApp, Instagram e Facebook",
    vendor: "Meta",
    product: "WhatsApp, Instagram e Facebook",
    purpose: "preview",
    source: "meta-bots",
    ifBlocked: "o robô que monta a prévia do link compartilhado nos apps da Meta não pode ler a página",
  },
];
