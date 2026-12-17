import { AI_CRAWLERS } from "@onejur/presence/bots";
import {
  headerCanonicals,
  indexingRules,
  bylineOf,
  isArticle,
  isQuestion,
  type PageFacts,
} from "@onejur/presence/html";
import { allowed, type ParsedRobots, type RobotsRule } from "@onejur/presence/robots";
import { GROUPS, IDENTITY_TYPES, RICH_RESULTS_TEST, checkOf, type CheckId } from "@onejur/presence/rules";
import type { SitemapKind } from "@onejur/presence/sitemap";
import { sourceOf } from "@onejur/presence/sources";
import { speedFindings } from "@onejur/presence/speed";
import type {
  AccessibilityReport,
  CrawlerVerdict,
  FetchError,
  FetchedPage,
  Finding,
  FindingGroup,
  FindingOccurrence,
  NotChecked,
  PageSource,
  RedirectHop,
  SourceRef,
  SpeedReport,
  SpeedResult,
} from "@onejur/presence/types";
import { clip, comparable, labelOf, normalizeUrl } from "@onejur/presence/util";

/**
 * The checks. Every finding, its group and its order come from here and from
 * `rules.ts`; whoever shows them only relays them. A check that lacks its
 * reading says what was not checked, never that all is well. Ported from
 * flyee.club's search-presence (checks.mjs), without the reading in a browser:
 * a page is judged on the HTML its server sends.
 */

export type ScanPage = {
  requested: string;
  source: PageSource;
  /** The read, its body dropped once `page` is taken from it. */
  fetch: FetchedPage;
  /** What the HTML says; null when the answer is not HTML or did not come. */
  page: PageFacts | null;
  /** Whether a sitemap lists the address; null when no sitemap was read whole. */
  inSitemap: boolean | null;
  /** The sitemap's own address for this page, when it lists a variation of it. */
  sitemapVariant: string | null;
};

export type RobotsRead = {
  url: string;
  /** `absent`: 4xx, every path allowed; `unreachable`: 5xx, 429 or no answer, everything blocked; `html`: a page where the file should be. */
  kind: "ok" | "absent" | "html" | "unreachable";
  status: number | null;
  error: string | null;
  parsed: ParsedRobots | null;
};

export type SitemapFile = {
  url: string;
  via: "robots" | "guess" | "index";
  status: number | null;
  kind: SitemapKind | null;
  count: number;
  problems: string[];
  truncated: boolean;
};

export type SitemapsRead = {
  found: boolean;
  /** No sitemap named in robots.txt: the usual addresses were tried. */
  guessed: boolean;
  /** Every file of an index was read, so a page missing from it is missing indeed. */
  complete: boolean;
  files: SitemapFile[];
  /** Every page address listed, normalized, to the address as written. */
  urls: Map<string, string>;
  /** Files of an index left unread. */
  skippedFiles: number;
};

export type Probe = { url: string; status: number | null; redirects: RedirectHop[]; error: FetchError | null };

export type Scan = {
  input: string;
  origin: string;
  pages: ScanPage[];
  /** robots.txt by origin: the site's, and the others' its pages ended on. */
  robots: Record<string, RobotsRead>;
  sitemaps: SitemapsRead;
  probes: { soft404?: Probe; http?: Probe };
  /** Null when no speed was measured. */
  speed: SpeedResult[] | null;
  limits: { maxPages: number; skipped: number };
};

export type ChecksResult = {
  findings: Finding[];
  crawlers: CrawlerVerdict[];
  speed: SpeedReport[];
  accessibility: AccessibilityReport[];
  notChecked: NotChecked[];
};

type Bucket = { occurrences: FindingOccurrence[]; site: string[]; sources: string[] };

type Access = {
  state: "allowed" | "blocked" | "blocked_by_error" | "unknown";
  via: string | null;
  rule: RobotsRule | null;
};

/** Robots access of one crawler to one address, by the robots.txt of that address's site. */
function access(scan: Scan, token: string, url: string, fallback?: string): Access {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { state: "unknown", via: null, rule: null };
  }
  const robots = scan.robots[parsed.origin];
  if (!robots) return { state: "unknown", via: null, rule: null };
  if (robots.kind === "unreachable") return { state: "blocked_by_error", via: null, rule: null };
  if (robots.kind === "absent" || !robots.parsed) return { state: "allowed", via: null, rule: null };
  const result = allowed(robots.parsed, token, `${parsed.pathname}${parsed.search}`, { fallback });
  return { state: result.allowed ? "allowed" : "blocked", via: result.via, rule: result.rule };
}

/** `pela regra "Disallow: /loja" do grupo ...`: the rule that decided, ready to follow "bloqueada". */
function ruleText(result: Access): string {
  if (!result.rule) return "";
  const group =
    result.via === "*"
      ? "do grupo de todos os robôs (User-agent: *)"
      : result.via?.startsWith("fallback:")
        ? `do grupo ${result.via.slice(9)}, que ele segue quando o robots.txt não fala dele`
        : "do grupo dele";
  return `pela regra "${result.rule.type === "allow" ? "Allow" : "Disallow"}: ${result.rule.path}" ${group}`;
}

function variantOf(a: string, b: string): boolean {
  try {
    const x = new URL(a);
    const y = new URL(b);
    const host = (h: string) => h.replace(/^www\./, "");
    const path = (p: string) => p.replace(/\/+$/, "") || "/";
    return (
      host(x.hostname) === host(y.hostname) &&
      x.port === y.port &&
      path(x.pathname) === path(y.pathname) &&
      x.search === y.search
    );
  } catch {
    return false;
  }
}

function headingSkips(list: { level: number; text: string }[]) {
  const skips: { from: { level: number; text: string }; to: { level: number; text: string } }[] = [];
  for (let i = 1; i < list.length; i++) {
    if (list[i]!.level > list[i - 1]!.level + 1) skips.push({ from: list[i - 1]!, to: list[i]! });
  }
  return skips;
}

const who = (row: { vendor: string; product: string }) =>
  row.vendor === row.product ? row.vendor : `${row.vendor}, ${row.product}`;

function sourceRefs(ids: readonly string[]): SourceRef[] {
  return ids.map((id) => {
    const source = sourceOf(id);
    return { id, url: source?.url ?? null, checkedOn: source?.checkedOn ?? "" };
  });
}

/** All the checks over one scan. */
export function runChecks(scan: Scan, { now = new Date() }: { now?: Date } = {}): ChecksResult {
  const found = new Map<CheckId, Bucket>();
  const notChecked: NotChecked[] = [];
  const origin = scan.origin;
  const label = (url: string) => labelOf(url, origin);

  const add = (
    id: CheckId,
    entry: { page?: string; url?: string; evidence: string; pages?: string[]; sources?: string[] },
  ) => {
    checkOf(id);
    const bucket = found.get(id) ?? { occurrences: [], site: [], sources: [] };
    found.set(id, bucket);
    for (const source of entry.sources ?? []) if (!bucket.sources.includes(source)) bucket.sources.push(source);
    if (entry.page) {
      if (!bucket.occurrences.some((item) => item.page === entry.page && item.evidence === entry.evidence)) {
        bucket.occurrences.push({
          page: entry.page,
          url: entry.url ?? null,
          evidence: entry.evidence,
          ...(entry.pages ? { pages: entry.pages } : {}),
        });
      }
    } else if (!bucket.site.includes(entry.evidence)) {
      bucket.site.push(entry.evidence);
    }
  };

  const finish = (
    crawlers: CrawlerVerdict[],
    speed: SpeedReport[],
    accessibility: AccessibilityReport[],
  ): ChecksResult => {
    const groupOrder = new Map(GROUPS.map((group, index) => [group.id, index]));
    const findings: Finding[] = [...found.entries()].map(([id, bucket]) => {
      const check = checkOf(id);
      const occurrences: FindingOccurrence[] = [
        ...bucket.site.map((evidence) => ({ page: null, url: null, evidence })),
        ...bucket.occurrences,
      ];
      const affected = new Set(bucket.occurrences.flatMap((entry) => entry.pages ?? [entry.page as string]));
      return {
        id,
        group: check.group,
        rank: check.rank,
        title: check.title,
        fix: check.fix,
        sources: sourceRefs(bucket.sources.length ? bucket.sources : check.sources),
        count: Math.max(affected.size, bucket.site.length ? 1 : 0),
        occurrences,
      };
    });
    findings.sort(
      (a, b) => (groupOrder.get(a.group) ?? 0) - (groupOrder.get(b.group) ?? 0) || a.rank - b.rank || b.count - a.count,
    );
    return { findings, crawlers, speed, accessibility, notChecked };
  };

  const home = scan.pages[0];
  if (!home || (home.fetch.error && home.fetch.status === null)) {
    add("site_unreachable", { evidence: `${scan.input}: ${home?.fetch.error?.message ?? "não abriu"}.` });
    notChecked.push({ what: "Todo o resto", why: "o site não abriu, então nenhuma página foi lida" });
    return finish([], [], []);
  }

  // robots.txt of the site
  const robots = scan.robots[origin];
  if (robots?.kind === "unreachable") {
    add("robots_unreachable", {
      evidence: `${label(robots.url)} ${robots.status ? `respondeu ${robots.status}` : `não abriu: ${robots.error ?? "erro de rede"}`}.`,
    });
  }
  if (robots?.kind === "html")
    add("robots_is_html", { evidence: `${label(robots.url)} devolve uma página HTML no lugar do arquivo de regras.` });

  const titles = new Map<string, { text: string; pages: string[] }>();
  const descriptions = new Map<string, { text: string; pages: string[] }>();
  const checkedFinals = new Set<string>();
  const structured: { page: string; types: string[] }[] = [];
  const readable: string[] = [];

  for (const record of scan.pages) {
    const fetch = record.fetch;
    const finalUrl = fetch.finalUrl ?? record.requested;
    const page = record.page;
    const pageLabel = label(finalUrl);
    const requestedLabel = label(record.requested);
    const inSitemap = record.source === "sitemap" ? " O sitemap lista este endereço." : "";

    if (fetch.error && ["too_many_redirects", "redirect_loop", "bad_redirect", "not_http"].includes(fetch.error.code)) {
      add("redirect_broken", {
        page: requestedLabel,
        url: record.requested,
        evidence: `${requestedLabel} ${fetch.error.message}.${inSitemap}`,
      });
      continue;
    }
    if (fetch.error) {
      add("error_status", {
        page: requestedLabel,
        url: record.requested,
        evidence: `${requestedLabel} não abriu: ${fetch.error.message}.${inSitemap}`,
      });
      continue;
    }
    if ((fetch.status ?? 0) >= 400) {
      add("error_status", {
        page: requestedLabel,
        url: record.requested,
        evidence: `${requestedLabel} respondeu ${fetch.status}.${inSitemap}`,
      });
      continue;
    }
    if (record.source === "sitemap" && normalizeUrl(record.requested) !== normalizeUrl(finalUrl)) {
      add("sitemap_redirects", {
        page: requestedLabel,
        url: record.requested,
        evidence: `${requestedLabel} leva a ${pageLabel}.`,
      });
    }

    // the same page reached through another address (a redirect) is checked once
    const finalKey = normalizeUrl(finalUrl) ?? finalUrl;
    if (checkedFinals.has(finalKey)) continue;
    checkedFinals.add(finalKey);

    const google = access(scan, "Googlebot", finalUrl);
    if (google.state === "blocked")
      add("googlebot_blocked", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel} está bloqueada ${ruleText(google)}.${inSitemap}`,
      });

    if (!page) {
      notChecked.push({
        what: `O conteúdo de ${pageLabel}`,
        why: `a resposta não é uma página HTML (${fetch.contentType ?? "sem tipo"})`,
      });
      continue;
    }
    readable.push(finalUrl);

    // indexing rules
    const rules = indexingRules(page, fetch.headers);
    if (rules.noindex.length) {
      const where = [...new Set(rules.noindex.map((item) => item.where))].join(" e ");
      const hidden =
        google.state === "blocked"
          ? " Como o robots.txt também bloqueia a página, o Google nem chega a ler o noindex."
          : "";
      add("noindex", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel} traz noindex na ${where}.${hidden}${inSitemap}`,
      });
    }
    for (const item of rules.unavailable) {
      const when = Date.parse(item.date);
      if (Number.isFinite(when) && when < now.getTime())
        add("unavailable_after", {
          page: pageLabel,
          url: finalUrl,
          evidence: `${pageLabel} expirou em ${item.date} (${item.where}).`,
        });
    }
    if (rules.nosnippet.length)
      add("nosnippet", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel} traz ${rules.nosnippet[0]!.rule} na ${rules.nosnippet[0]!.where}.`,
      });

    // canonical
    const canonicals = [...page.canonicals.filter((item) => item.url), ...headerCanonicals(fetch.headers, finalUrl)];
    const distinct = [
      ...new Set(
        canonicals.map((item) => normalizeUrl(item.url as string)).filter((url): url is string => Boolean(url)),
      ),
    ];
    const self = normalizeUrl(finalUrl) ?? finalUrl;
    if (distinct.length > 1) {
      add("canonical_conflict", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel} indica ${distinct.length} canônicas diferentes: ${distinct.slice(0, 3).map(label).join(", ")}.`,
      });
    } else if (distinct.length === 1 && distinct[0] !== self) {
      const target = label(distinct[0]!);
      if (variantOf(distinct[0]!, self))
        add("canonical_variant", {
          page: pageLabel,
          url: finalUrl,
          evidence: `${pageLabel} aponta como canônica ${target}, uma variação do próprio endereço.`,
        });
      else
        add("canonical_elsewhere", {
          page: pageLabel,
          url: finalUrl,
          evidence: `${pageLabel} aponta como canônica ${target}.${inSitemap}`,
        });
    }
    const relative = page.canonicals.find((item) => item.href && !/^https?:\/\//i.test(item.href.trim()));
    if (relative)
      add("canonical_relative", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel} escreve o canonical como "${clip(relative.href, 60)}".`,
      });

    // title and description
    if (!page.title) add("title_missing", { page: pageLabel, url: finalUrl, evidence: `${pageLabel} não tem title.` });
    else {
      const key = comparable(page.title);
      const entry = titles.get(key) ?? { text: page.title, pages: [] };
      titles.set(key, entry);
      entry.pages.push(pageLabel);
    }
    if (!page.description)
      add("description_missing", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel} não tem meta description.`,
      });
    else {
      const key = comparable(page.description);
      const entry = descriptions.get(key) ?? { text: page.description, pages: [] };
      descriptions.set(key, entry);
      entry.pages.push(pageLabel);
    }

    // the content a crawler that runs no JavaScript gets: a page a script framework builds whole
    const h1 = page.headings.filter((item) => item.level === 1);
    if (!h1.length && page.mainWords < 50 && (page.appShell || page.noscriptAsksJs)) {
      const sign = page.appShell
        ? `um elemento #${page.appShell} vazio, onde o JavaScript monta a página`
        : "um aviso para ligar o JavaScript";
      add("content_needs_js", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel}: o HTML que o servidor manda tem ${page.mainWords} palavra${page.mainWords === 1 ? "" : "s"} de texto e nenhum h1, e traz ${sign}.`,
      });
    }

    // headings
    if (!h1.length) {
      const first = page.headings[0];
      add("h1_missing", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel} não tem h1${first ? `; o primeiro título é um h${first.level} ("${clip(first.text, 50)}")` : ""}.`,
      });
    }
    if (h1.length > 1)
      add("h1_multiple", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel} tem ${h1.length} h1: ${h1
          .slice(0, 3)
          .map((item) => `"${clip(item.text, 40)}"`)
          .join(", ")}.`,
      });
    const skips = headingSkips(page.headings);
    if (skips.length) {
      const first = skips[0]!;
      const more = skips.length > 1 ? `, e há mais ${skips.length - 1} salto${skips.length > 2 ? "s" : ""} assim` : "";
      add("heading_skips", {
        page: pageLabel,
        url: finalUrl,
        evidence: `Em ${pageLabel}, "${clip(first.to.text, 50)}" é h${first.to.level} logo depois de um h${first.from.level}${more}.`,
      });
    }

    // images
    if (page.images.withoutAlt > 0) {
      const sample = page.images.samples.filter(Boolean).map(label).slice(0, 2);
      add("images_without_alt", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel}: ${page.images.withoutAlt} de ${page.images.count} imagens sem o atributo alt${sample.length ? `, como ${sample.join(" e ")}` : ""}.`,
      });
    }

    // link preview
    const og = page.og;
    const missing = [!og.title ? "og:title" : null, !og.image ? "og:image" : null].filter(
      (item): item is string => item !== null,
    );
    if (missing.length)
      add("preview_missing", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel} não tem ${missing.join(" nem ")}.`,
      });
    else if (og.image && !/^https?:\/\//i.test(og.image)) {
      add("preview_missing", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel} põe a imagem da prévia num endereço relativo ("${clip(og.image, 60)}"); a prévia precisa do endereço completo.`,
      });
    } else if (og.image && /^http:\/\//i.test(og.image) && /^https:/i.test(finalUrl)) {
      add("preview_missing", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel} põe a imagem da prévia num endereço sem https (${clip(og.image, 60)}).`,
      });
    } else {
      const lacking = [!og.type ? "og:type" : null, !og.url ? "og:url" : null].filter(
        (item): item is string => item !== null,
      );
      if (lacking.length)
        add("preview_incomplete", {
          page: pageLabel,
          url: finalUrl,
          evidence: `${pageLabel} não tem ${lacking.join(" nem ")}.`,
        });
    }

    // structured data
    page.jsonld.forEach((item, index) => {
      if (item.ok && item.context && item.types.length) return;
      const why = !item.ok
        ? `não é um JSON válido (${item.error})`
        : !item.context
          ? "não diz o vocabulário (@context com schema.org)"
          : "não diz o tipo (@type)";
      add("jsonld_invalid", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel}, bloco ${index + 1} de ${page.jsonld.length}: ${why}.`,
      });
    });
    structured.push({ page: pageLabel, types: [...new Set(page.jsonld.flatMap((item) => item.types))] });

    // mixed content
    if (/^https:/i.test(finalUrl) && page.insecure.length) {
      const many =
        page.insecure.length === 5
          ? "5 ou mais arquivos"
          : `${page.insecure.length} arquivo${page.insecure.length > 1 ? "s" : ""}`;
      add("mixed_content", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel} carrega ${many} por http, como ${clip(page.insecure[0], 70)}.`,
      });
    }

    // signs of a page that can be cited
    const question = isQuestion(page.title) || page.headings.some((item) => item.level === 1 && isQuestion(item.text));
    const blocks = page.blocks;
    if (question && blocks.some((block) => block.kind === "heading")) {
      const start = blocks.findIndex((block) => block.kind === "heading" && block.level === 1);
      const from = start >= 0 ? start + 1 : blocks.findIndex((block) => block.kind === "heading") + 1;
      const next = blocks[from];
      if (!next || next.kind === "heading") {
        const asked = page.headings.find((item) => item.level === 1)?.text ?? page.title;
        const below = next?.kind === "heading" ? `outro título ("${clip(next.text, 50)}")` : "nada de texto";
        add("answer_not_on_top", {
          page: pageLabel,
          url: finalUrl,
          evidence: `${pageLabel} pergunta "${clip(asked, 70)}", e logo abaixo vem ${below}.`,
        });
      }
    }
    const questionHeadings: { text: string; answered: boolean }[] = [];
    blocks.forEach((block, i) => {
      if (block.kind !== "heading" || block.level < 2 || block.level > 4 || !isQuestion(block.text)) return;
      const next = blocks[i + 1];
      questionHeadings.push({ text: block.text, answered: Boolean(next && next.kind !== "heading") });
    });
    const unanswered = questionHeadings.filter((item) => !item.answered);
    if (unanswered.length) {
      add("questions_without_answer", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel}: ${unanswered.length} de ${questionHeadings.length} subtítulos que perguntam não têm resposta logo abaixo, como "${clip(unanswered[0]!.text, 60)}".`,
      });
    }
    if (isArticle(page)) {
      const byline = bylineOf(page);
      if (!byline.date.length || !byline.author.length) {
        const lacking = [!byline.date.length ? "a data" : null, !byline.author.length ? "o autor" : null].filter(
          (item): item is string => item !== null,
        );
        add("byline_missing", {
          page: pageLabel,
          url: finalUrl,
          evidence: `${pageLabel} é um artigo e não mostra ${lacking.join(" nem ")} em nenhuma forma que a conferência lê.`,
        });
      }
    }

    // the sitemap
    if (scan.sitemaps.found && scan.sitemaps.complete && record.source !== "sitemap" && record.inSitemap === false) {
      const variant = record.sitemapVariant
        ? ` O sitemap lista ${label(record.sitemapVariant)}, uma variação deste endereço.`
        : "";
      add("not_in_sitemap", {
        page: pageLabel,
        url: finalUrl,
        evidence: `${pageLabel} não está no sitemap.${variant}`,
      });
    }
  }

  const repeated = (text: string, pages: string[]) =>
    `"${clip(text, 70)}" em ${pages.length} páginas: ${pages.slice(0, 5).join(", ")}${pages.length > 5 ? ` e mais ${pages.length - 5}` : ""}.`;
  for (const { text, pages } of titles.values())
    if (pages.length > 1) add("title_repeated", { page: pages[0], evidence: repeated(text, pages), pages });
  for (const { text, pages } of descriptions.values())
    if (pages.length > 1) add("description_repeated", { page: pages[0], evidence: repeated(text, pages), pages });

  // https, and the address that does not exist
  const homeUrl = home.fetch.finalUrl ?? home.requested;
  if (/^http:/i.test(homeUrl)) {
    add("not_https", { evidence: `A página inicial abre em ${homeUrl}.` });
  } else if (scan.probes.http) {
    const probe = scan.probes.http;
    const first = probe.redirects[0];
    if (probe.error && !first)
      notChecked.push({ what: "O endereço com http", why: `não abriu (${probe.error.message})` });
    else if (!first)
      add("http_not_redirected", {
        evidence: `${probe.url} abre a página (${probe.status}) em vez de levar ao https.`,
      });
    else if (!/^https:/i.test(first.location))
      add("http_not_redirected", { evidence: `${probe.url} leva a ${first.location}, sem https.` });
    else if (first.status === 302 || first.status === 303 || first.status === 307) {
      add("http_not_redirected", {
        evidence: `${probe.url} leva ao https com redirecionamento temporário (${first.status}); o certo é o permanente (301).`,
      });
    }
  }
  const soft = scan.probes.soft404;
  if (soft) {
    if (soft.error && soft.status === null)
      notChecked.push({ what: "O endereço que não existe", why: `não abriu (${soft.error.message})` });
    else if (soft.status === 200 && !soft.redirects.length)
      add("soft_404", { evidence: `${label(soft.url)}, que não existe, respondeu 200.` });
  }

  // sitemaps
  const sitemaps = scan.sitemaps;
  if (!sitemaps.found) {
    const tried = sitemaps.files.map((file) => `${label(file.url)} (${file.status ?? "sem resposta"})`).join(", ");
    add("sitemap_missing", {
      evidence: sitemaps.files.length
        ? `Nenhum dos endereços tentados respondeu com um sitemap: ${tried}.`
        : "O robots.txt não cita sitemap e a conferência não achou um nos endereços de costume.",
    });
  } else {
    for (const file of sitemaps.files.filter((item) => item.problems.length))
      add("sitemap_problem", { evidence: `${label(file.url)}: ${file.problems.join("; ")}.` });
    if (sitemaps.guessed && !robots?.parsed?.sitemaps.length) {
      const where =
        sitemaps.files.find((file) => file.kind === "urlset" || file.kind === "index" || file.kind === "text")?.url ??
        "um endereço de costume";
      add("sitemap_not_in_robots", { evidence: `O sitemap está em ${where}, e o robots.txt não diz isso.` });
    }
    for (const file of sitemaps.files.filter((item) => item.truncated)) {
      notChecked.push({
        what: `O fim do sitemap ${label(file.url)}`,
        why: "o arquivo passa de 2 MB, e a conferência lê só até aí",
      });
    }
    if (sitemaps.skippedFiles > 0) {
      const many = sitemaps.skippedFiles > 1;
      notChecked.push({
        what: `${sitemaps.skippedFiles} sitemap${many ? "s" : ""} do índice`,
        why: "a conferência lê os primeiros arquivos do índice; por isso ela não diz que uma página está fora do sitemap",
      });
    }
  }

  // who the firm is, on the home page
  const homeStructured = home.page ? structured[0] : undefined;
  if (homeStructured) {
    const types = new Set(homeStructured.types.map((type) => type.toLowerCase()));
    const org = IDENTITY_TYPES.organization.some((type) => types.has(type.toLowerCase()));
    const site = IDENTITY_TYPES.website.some((type) => types.has(type.toLowerCase()));
    if (!org || !site) {
      const lacking = [!org ? "Organization" : null, !site ? "WebSite" : null].filter(
        (item): item is string => item !== null,
      );
      add("home_identity", {
        page: label(homeUrl),
        url: homeUrl,
        evidence: `A página inicial não tem ${lacking.join(" nem ")}.`,
      });
    }
  }

  // AI crawlers, by purpose
  const crawlers = crawlerVerdicts(scan, readable);
  if (robots?.kind !== "unreachable") {
    const byPurpose: [CrawlerVerdict["purpose"], CheckId][] = [
      ["search", "ai_search_blocked"],
      ["user", "ai_user_blocked"],
      ["training", "ai_training_blocked"],
      ["preview", "preview_bot_blocked"],
    ];
    for (const [purpose, id] of byPurpose) {
      for (const row of crawlers.filter(
        (item) => item.purpose === purpose && (item.choice === "blocked" || item.choice === "partial"),
      )) {
        const where =
          row.choice === "partial"
            ? ` em ${row.extraPages.length} das ${row.googlePages} páginas que o Google pode ler (${row.extraPages.slice(0, 3).join(", ")})`
            : "";
        const rule = row.rule ? ` ${row.rule}` : "";
        add(id, {
          evidence: `${row.token} (${who(row)}) está bloqueado${where}${rule}: ${row.ifBlocked}.`,
          sources: [row.source],
        });
      }
    }
  }

  // speed and accessibility, by Google's PageSpeed Insights
  let speedReports: SpeedReport[] = [];
  const accessibility: AccessibilityReport[] = [];
  if (scan.speed === null) {
    notChecked.push({
      what: "Velocidade e Core Web Vitals",
      why: "a conferência rodou sem o teste de velocidade do Google",
    });
    notChecked.push({
      what: "A acessibilidade pelo teste do Google",
      why: "a conferência rodou sem o teste do Google",
    });
  } else {
    const speed = speedFindings(scan.speed, label);
    speedReports = speed.reports;
    for (const finding of speed.findings) {
      add(
        finding.id,
        finding.page
          ? { page: finding.page, url: finding.url ?? undefined, evidence: finding.evidence }
          : { evidence: finding.evidence },
      );
    }
    for (const result of scan.speed) {
      if (result.outcome === "measured" && result.accessibility) {
        accessibility.push({
          url: result.url,
          strategy: result.strategy,
          score: result.accessibility.score,
          failed: result.accessibility.failed,
        });
      }
    }
    const failed = speedReports.filter((report) => !report.verdict);
    if (!speedReports.length) {
      notChecked.push({ what: "Velocidade e Core Web Vitals", why: "nenhuma página lida pode ir ao teste do Google" });
    } else if (failed.length === speedReports.length) {
      notChecked.push({
        what: "Velocidade e Core Web Vitals",
        why: failed[0]!.detail ?? "o teste do Google não respondeu",
      });
    } else {
      for (const report of failed) {
        notChecked.push({
          what: `A velocidade de ${label(report.url)} ${report.strategy === "mobile" ? "no celular" : "no computador"}`,
          why: report.detail ?? "o teste do Google não respondeu",
        });
      }
    }
    if (!accessibility.length && speedReports.length) {
      notChecked.push({
        what: "A acessibilidade pelo teste do Google",
        why: failed[0]?.detail ?? "o teste do Google não devolveu a acessibilidade",
      });
    }
  }

  // what this reading cannot see
  if (scan.limits.skipped > 0) {
    const many = scan.limits.skipped > 1;
    notChecked.push({
      what: `${scan.limits.skipped} página${many ? "s" : ""} do sitemap`,
      why: `a conferência lê até ${scan.limits.maxPages} páginas`,
    });
  }
  notChecked.push(
    {
      what: "O conteúdo que só aparece depois do JavaScript, página por página",
      why: "a conferência lê o HTML que o servidor manda e não abre a página num navegador; ela só reconhece a página que o JavaScript monta inteira",
    },
    { what: "Se as IAs citam o site hoje", why: "a conferência lê o site, não as respostas das IAs" },
    { what: "O que o Search Console mostra (páginas no índice, buscas e cliques)", why: "só quem é dono da conta vê" },
    {
      what: "Bloqueio de robôs no firewall ou na hospedagem",
      why: "a leitura desta conferência não reproduz o que o robô de verdade recebe; o robots.txt é só uma das portas",
    },
    {
      what: "As propriedades obrigatórias de cada dado estruturado",
      why: `quem confere é o Teste de pesquisa aprimorada do Google (${RICH_RESULTS_TEST})`,
    },
    { what: "Versões em outros idiomas (hreflang)", why: "fora desta versão" },
  );

  return finish(crawlers.map(publicVerdict), speedReports, accessibility);
}

type CrawlerRow = CrawlerVerdict & { extraPages: string[]; googlePages: number };

/** A row without what only the checks use. */
function publicVerdict(row: CrawlerRow): CrawlerVerdict {
  return {
    token: row.token,
    vendor: row.vendor,
    product: row.product,
    purpose: row.purpose,
    access: row.access,
    choice: row.choice,
    blockedPages: row.blockedPages,
    rule: row.rule,
    robotsMayNotApply: row.robotsMayNotApply,
    ifBlocked: row.ifBlocked,
    source: row.source,
  };
}

/**
 * Every crawler of `bots.ts` against every page read. `access` is what
 * robots.txt says to the crawler; `choice` is the part that differs from
 * Googlebot, the site owner's choice about AI.
 */
function crawlerVerdicts(scan: Scan, readable: string[]): CrawlerRow[] {
  const origin = scan.origin;
  const urls = [...new Map(readable.map((url) => [normalizeUrl(url) ?? url, url])).values()];
  const google = new Map(urls.map((url) => [url, access(scan, "Googlebot", url).state]));
  return AI_CRAWLERS.map((crawler) => {
    const states = urls.map((url) => ({
      url,
      label: labelOf(url, origin),
      ...access(scan, crawler.token, url, crawler.fallback),
    }));
    const blocked = states.filter((item) => item.state === "blocked" || item.state === "blocked_by_error");
    const known = states.filter((item) => item.state !== "unknown");
    let state: CrawlerVerdict["access"] = "not_checked";
    if (known.length) state = !blocked.length ? "allowed" : blocked.length === known.length ? "blocked" : "partial";
    if (states.some((item) => item.state === "blocked_by_error")) state = "blocked_by_error";
    const googleOpen = known.filter((item) => google.get(item.url) === "allowed");
    const extra = blocked.filter((item) => google.get(item.url) === "allowed");
    let choice: CrawlerVerdict["choice"] = "allowed";
    if (crawler.purpose === "google" || !googleOpen.length)
      choice = state === "not_checked" ? "not_checked" : "like_google";
    else if (extra.length) choice = extra.length === googleOpen.length ? "blocked" : "partial";
    if (state === "blocked_by_error") choice = "blocked_by_error";
    const decider =
      extra.find((item) => item.rule) ?? blocked.find((item) => item.rule) ?? states.find((item) => item.rule) ?? null;
    return {
      token: crawler.token,
      vendor: crawler.vendor,
      product: crawler.product,
      purpose: crawler.purpose,
      access: state,
      choice,
      blockedPages: blocked.map((item) => item.label),
      rule: decider ? ruleText(decider) : null,
      robotsMayNotApply: Boolean(crawler.robotsMayNotApply),
      ifBlocked: crawler.ifBlocked,
      source: crawler.source,
      extraPages: extra.map((item) => item.label),
      googlePages: googleOpen.length,
    };
  });
}

/** How many findings each group has. */
export function countsOf(findings: Finding[]): Record<FindingGroup, number> {
  const counts: Record<FindingGroup, number> = { bloqueia: 0, corrigir: 0, melhorar: 0, escolha: 0 };
  for (const finding of findings) counts[finding.group] += 1;
  return counts;
}
