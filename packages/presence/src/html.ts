import { fold, normalizeUrl, words } from "@onejur/presence/util";

/**
 * Reads the HTML a server sends without running any script: what a crawler
 * that does not run JavaScript sees (the AI crawlers a 2024 study followed run
 * none; Google does). A small tokenizer and one pass that keeps only what the
 * checks need. Ported from flyee.club's search-presence (html.mjs).
 */

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  shy: "",
  copy: "©",
  hellip: "…",
  middot: "·",
  bull: "•",
  laquo: "«",
  raquo: "»",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  ordm: "º",
  ordf: "ª",
  deg: "°",
  euro: "€",
  times: "×",
  divide: "÷",
  iexcl: "¡",
  iquest: "¿",
  sect: "§",
  aacute: "á",
  agrave: "à",
  acirc: "â",
  atilde: "ã",
  auml: "ä",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  euml: "ë",
  iacute: "í",
  igrave: "ì",
  icirc: "î",
  iuml: "ï",
  oacute: "ó",
  ograve: "ò",
  ocirc: "ô",
  otilde: "õ",
  ouml: "ö",
  uacute: "ú",
  ugrave: "ù",
  ucirc: "û",
  uuml: "ü",
  ccedil: "ç",
  ntilde: "ñ",
  Aacute: "Á",
  Agrave: "À",
  Acirc: "Â",
  Atilde: "Ã",
  Auml: "Ä",
  Eacute: "É",
  Egrave: "È",
  Ecirc: "Ê",
  Euml: "Ë",
  Iacute: "Í",
  Igrave: "Ì",
  Icirc: "Î",
  Iuml: "Ï",
  Oacute: "Ó",
  Ograve: "Ò",
  Ocirc: "Ô",
  Otilde: "Õ",
  Ouml: "Ö",
  Uacute: "Ú",
  Ugrave: "Ù",
  Ucirc: "Û",
  Uuml: "Ü",
  Ccedil: "Ç",
  Ntilde: "Ñ",
  // The dashes and the trademark signs come from their code points: the copy rules keep them out of the source.
  mdash: String.fromCodePoint(0x2014),
  ndash: String.fromCodePoint(0x2013),
  reg: String.fromCodePoint(0xae),
  trade: String.fromCodePoint(0x2122),
};

export function decodeEntities(text: unknown): string {
  return String(text ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);?/gi, (match, name: string) => {
    if (name[0] === "#") {
      const code =
        name[1] === "x" || name[1] === "X" ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return match;
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    if (Object.hasOwn(NAMED, name)) return NAMED[name]!;
    if (Object.hasOwn(NAMED, name.toLowerCase())) return NAMED[name.toLowerCase()]!;
    return match;
  });
}

export type Token =
  | { type: "text"; text: string; raw?: boolean }
  | { type: "start"; name: string; attrs: Record<string, string>; selfClosing: boolean }
  | { type: "end"; name: string };

const VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
  "keygen",
]);
const RAW_TEXT = new Set(["script", "style", "xmp", "iframe", "noembed", "noframes"]);
const RCDATA = new Set(["title", "textarea"]);

const START = /<([a-zA-Z][^\s/>]*)/y;
const ATTR = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/y;
const END = /<\/([a-zA-Z][^\s/>]*)[^>]*>/y;

/** HTML to a flat list of tokens: start, end and text. Comments, doctypes and processing instructions are dropped. */
export function tokenize(html: string): Token[] {
  const source = String(html ?? "");
  const tokens: Token[] = [];
  const n = source.length;
  let i = 0;
  while (i < n) {
    const lt = source.indexOf("<", i);
    if (lt === -1) {
      tokens.push({ type: "text", text: source.slice(i) });
      break;
    }
    if (lt > i) tokens.push({ type: "text", text: source.slice(i, lt) });
    if (source.startsWith("<!--", lt)) {
      const end = source.indexOf("-->", lt + 4);
      i = end === -1 ? n : end + 3;
      continue;
    }
    if (source.startsWith("<![CDATA[", lt)) {
      const end = source.indexOf("]]>", lt + 9);
      tokens.push({ type: "text", text: source.slice(lt + 9, end === -1 ? n : end), raw: true });
      i = end === -1 ? n : end + 3;
      continue;
    }
    const next = source[lt + 1] ?? "";
    if (next === "!" || next === "?") {
      const end = source.indexOf(">", lt);
      i = end === -1 ? n : end + 1;
      continue;
    }
    if (next === "/") {
      END.lastIndex = lt;
      const match = END.exec(source);
      if (match) {
        tokens.push({ type: "end", name: match[1]!.toLowerCase() });
        i = END.lastIndex;
      } else {
        const end = source.indexOf(">", lt);
        i = end === -1 ? n : end + 1;
      }
      continue;
    }
    START.lastIndex = lt;
    const start = START.exec(source);
    if (!start) {
      tokens.push({ type: "text", text: "<" });
      i = lt + 1;
      continue;
    }
    const name = start[1]!.toLowerCase();
    const attrs: Record<string, string> = {};
    let j = START.lastIndex;
    let selfClosing = false;
    while (j < n) {
      const char = source[j]!;
      if (char === ">") {
        j += 1;
        break;
      }
      if (char === "/" && source[j + 1] === ">") {
        selfClosing = true;
        j += 2;
        break;
      }
      if (/\s|\//.test(char)) {
        j += 1;
        continue;
      }
      ATTR.lastIndex = j;
      const attr = ATTR.exec(source);
      if (!attr || ATTR.lastIndex === j) {
        j += 1;
        continue;
      }
      const key = attr[1]!.toLowerCase();
      if (!Object.hasOwn(attrs, key)) attrs[key] = decodeEntities(attr[2] ?? attr[3] ?? attr[4] ?? "");
      j = ATTR.lastIndex;
    }
    tokens.push({ type: "start", name, attrs, selfClosing });
    i = j;
    if (!selfClosing && (RAW_TEXT.has(name) || RCDATA.has(name))) {
      const close = new RegExp(`</${name}[\\s/>]`, "ig");
      close.lastIndex = i;
      const found = close.exec(source);
      const stop = found ? found.index : n;
      const content = source.slice(i, stop);
      tokens.push({
        type: "text",
        text: RCDATA.has(name) ? decodeEntities(content) : content,
        raw: RAW_TEXT.has(name),
      });
      tokens.push({ type: "end", name });
      if (found) {
        const gt = source.indexOf(">", found.index);
        i = gt === -1 ? n : gt + 1;
      } else {
        i = n;
      }
    }
  }
  return tokens;
}

const BLOCK = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "body",
  "details",
  "dialog",
  "dd",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hgroup",
  "hr",
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "summary",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "ul",
]);
const CONTROLS = new Set(["a", "button", "label", "select", "option"]);
const HEAD_ELEMENTS = new Set(["head", "title", "meta", "link", "style", "script", "base", "noscript", "template"]);
const CHROME_ROLES = new Set(["navigation", "complementary", "contentinfo"]);
const ARTICLE_TYPES = new Set([
  "article",
  "newsarticle",
  "blogposting",
  "techarticle",
  "scholarlyarticle",
  "report",
  "liveblogposting",
]);
const RESOURCE_ATTR: Record<string, string> = {
  img: "src",
  script: "src",
  iframe: "src",
  video: "src",
  audio: "src",
  source: "src",
  embed: "src",
  track: "src",
  object: "data",
};
/** The ids the common script frameworks mount a page on (React, Vue, Next, Nuxt, Gatsby, Svelte, Angular). */
const MOUNT_IDS = new Set(["root", "app", "__next", "__nuxt", "___gatsby", "svelte", "app-root"]);
const MAX_LINKS = 500;

export type JsonLdBlock = { ok: boolean; error: string | null; types: string[]; context: boolean; data: unknown };
export type HeadingFact = { level: number; text: string; chrome: boolean };
export type PageBlock =
  | { kind: "text"; text: string; words: number }
  | { kind: "heading"; level: number; text: string }
  | { kind: "list" }
  | { kind: "table" };

/** What the checks read from one HTML document. */
export type PageFacts = {
  lang: string | null;
  title: string | null;
  description: string | null;
  /** The content of every `<meta name="robots">`, and of every `<meta name="googlebot">`. */
  robots: string[];
  googlebot: string[];
  canonicals: { href: string; url: string | null }[];
  og: {
    title: string | null;
    type: string | null;
    image: string | null;
    url: string | null;
    description: string | null;
    siteName: string | null;
  };
  articleMeta: { published: string | null; modified: string | null; author: string | null };
  authorMeta: string | null;
  authorLink: boolean;
  authorClass: boolean;
  times: string[];
  jsonld: JsonLdBlock[];
  microdata: { types: string[]; date: boolean; author: boolean };
  /** Every heading, in the order of the page. */
  headings: HeadingFact[];
  images: { count: number; withoutAlt: number; samples: string[] };
  /** The http and https addresses the page links to, absolute, without fragment, each once. */
  links: string[];
  lists: number;
  tables: number;
  /** The content in reading order, outside navigation, asides and the page footer. */
  blocks: PageBlock[];
  /** Words of every visible text. */
  words: number;
  /** Words outside navigation, asides and the page footer: the main text. */
  mainWords: number;
  /** Resources loaded over http (up to five). */
  insecure: string[];
  h1InArticle: boolean;
  /** The id of an empty element a script framework mounts the page on (`root`, `__next`), or null. */
  appShell: string | null;
  /** A `<noscript>` that asks for JavaScript. */
  noscriptAsksJs: boolean;
};

/** The type names of one JSON-LD document, without the vocabulary prefix. */
export function jsonLdTypes(data: unknown): string[] {
  const out: string[] = [];
  const visit = (node: unknown, depth: number) => {
    if (!node || typeof node !== "object" || depth > 3) return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth);
      return;
    }
    const record = node as Record<string, unknown>;
    const type = record["@type"];
    for (const value of Array.isArray(type) ? type : type ? [type] : []) {
      const name = String(value)
        .replace(/^https?:\/\/schema\.org\//i, "")
        .replace(/^schema:/i, "")
        .trim();
      if (name) out.push(name);
    }
    if (Array.isArray(record["@graph"])) for (const item of record["@graph"]) visit(item, depth + 1);
  };
  visit(data, 0);
  return [...new Set(out)];
}

function hasSchemaContext(data: unknown): boolean {
  const check = (context: unknown): boolean => {
    if (!context) return false;
    if (typeof context === "string") return /schema\.org/i.test(context);
    if (Array.isArray(context)) return context.some(check);
    if (typeof context === "object") {
      const record = context as Record<string, unknown>;
      return (
        Object.values(record).some((value) => typeof value === "string" && /schema\.org/i.test(value)) ||
        check(record["@vocab"])
      );
    }
    return false;
  };
  if (Array.isArray(data)) return data.length > 0 && data.every((item) => hasSchemaContext(item));
  return check((data as Record<string, unknown> | null)?.["@context"]);
}

/** Looks for a property anywhere in the first levels of a JSON-LD document. */
function findProperty(data: unknown, names: string[]): unknown {
  let found: unknown = null;
  const visit = (node: unknown, depth: number) => {
    if (found !== null || !node || typeof node !== "object" || depth > 4) return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1);
      return;
    }
    const record = node as Record<string, unknown>;
    for (const name of names) {
      if (record[name] !== undefined && record[name] !== null && record[name] !== "") {
        found = record[name];
        return;
      }
    }
    for (const value of Object.values(record)) if (value && typeof value === "object") visit(value, depth + 1);
  };
  visit(data, 0);
  return found;
}

function readJsonLd(text: string): JsonLdBlock {
  const body = String(text)
    .trim()
    .replace(/^<!--|-->$/g, "")
    .replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, "")
    .trim();
  if (!body) return { ok: false, error: "o bloco está vazio", types: [], context: false, data: null };
  try {
    const data: unknown = JSON.parse(body);
    return { ok: true, error: null, types: jsonLdTypes(data), context: hasSchemaContext(data), data };
  } catch (error) {
    return {
      ok: false,
      error: String((error as Error).message)
        .replace(/\s+/g, " ")
        .slice(0, 160),
      types: [],
      context: false,
      data: null,
    };
  }
}

function resolveUrl(href: string | undefined, base: string): string | null {
  if (href === undefined || href === null) return null;
  try {
    return new URL(String(href).trim(), base).href;
  } catch {
    return null;
  }
}

function tokensOf(text: string | undefined): string[] {
  return String(text ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

/** A title or heading that targets a question: it ends with "?" or opens like one (a criterion of the app, `criterio-citavel`). */
export function isQuestion(text: unknown): boolean {
  const value = String(text ?? "").trim();
  if (!value) return false;
  if (/[?？]\s*$/.test(value)) return true;
  const folded = fold(value);
  return /^(?:como |o que e |o que sao |por que |porque |quando |quanto custa|quanto tempo|qual |quais |how to |how do |how does |what is |what are |why |when |which )/.test(
    `${folded} `,
  );
}

type StackEntry = { name: string; chrome: boolean };

/**
 * Everything the checks read from one HTML document. `url` is the address the
 * HTML came from (after redirects): relative addresses resolve against it, or
 * against `<base href>`.
 */
export function readPage(html: string, url: string): PageFacts {
  let base = url;
  const out: PageFacts = {
    lang: null,
    title: null,
    description: null,
    robots: [],
    googlebot: [],
    canonicals: [],
    og: { title: null, type: null, image: null, url: null, description: null, siteName: null },
    articleMeta: { published: null, modified: null, author: null },
    authorMeta: null,
    authorLink: false,
    authorClass: false,
    times: [],
    jsonld: [],
    microdata: { types: [], date: false, author: false },
    headings: [],
    images: { count: 0, withoutAlt: 0, samples: [] },
    links: [],
    lists: 0,
    tables: 0,
    blocks: [],
    words: 0,
    mainWords: 0,
    insecure: [],
    h1InArticle: false,
    appShell: null,
    noscriptAsksJs: false,
  };
  const stack: StackEntry[] = [];
  const text: string[] = [];
  const links = new Set<string>();
  let heading: { level: number; text: string; chrome: boolean; article: boolean } | null = null;
  let block: { text: string; outside: number; chrome: boolean } | null = null;
  let pendingJsonLd = false;
  let mount: { name: string; id: string; empty: boolean } | null = null;

  const flags = () => {
    let chrome = false;
    let content = false;
    let hidden = false;
    let control = false;
    let head = false;
    let noscript = false;
    let list = 0;
    let article = false;
    for (const entry of stack) {
      if (entry.chrome) chrome = true;
      if (entry.name === "main" || entry.name === "article") content = true;
      if (entry.name === "article") article = true;
      if (entry.name === "template" || entry.name === "svg" || entry.name === "math") hidden = true;
      if (CONTROLS.has(entry.name)) control = true;
      if (entry.name === "head") head = true;
      if (entry.name === "noscript") noscript = true;
      if (entry.name === "ul" || entry.name === "ol" || entry.name === "dl") list += 1;
    }
    return { chrome, content, hidden, control, head, noscript, list, article };
  };
  const flush = () => {
    if (!block) return;
    const value = block.text.replace(/\s+/g, " ").trim();
    if (value && block.outside > 0 && !block.chrome)
      out.blocks.push({ kind: "text", text: value.slice(0, 600), words: words(value) });
    block = null;
  };
  const closeHeading = () => {
    if (!heading) return;
    const value = heading.text.replace(/\s+/g, " ").trim();
    out.headings.push({ level: heading.level, text: value, chrome: heading.chrome });
    if (heading.level === 1 && heading.article) out.h1InArticle = true;
    if (!heading.chrome) out.blocks.push({ kind: "heading", level: heading.level, text: value });
    heading = null;
  };

  for (const token of tokenize(html)) {
    if (token.type === "text") {
      if (pendingJsonLd) {
        out.jsonld.push(readJsonLd(token.text));
        pendingJsonLd = false;
        continue;
      }
      if (token.raw) continue;
      const state = flags();
      const top = stack[stack.length - 1]?.name;
      if (top === "title") {
        if (!state.hidden && out.title === null) out.title = token.text.replace(/\s+/g, " ").trim();
        continue;
      }
      if (mount && token.text.trim()) mount.empty = false;
      if (state.noscript && /javascript/i.test(token.text)) out.noscriptAsksJs = true;
      if (state.hidden || state.head || top === "textarea") continue;
      const value = decodeEntities(token.text);
      text.push(value);
      if (!state.chrome) out.mainWords += words(value);
      if (heading) {
        heading.text += value;
        continue;
      }
      if (!block) block = { text: "", outside: 0, chrome: state.chrome };
      block.text += value;
      if (!state.control) block.outside += words(value);
      continue;
    }

    if (token.type === "end") {
      const name = token.name;
      if (mount && mount.name === name) {
        if (mount.empty && !out.appShell) out.appShell = mount.id;
        mount = null;
      }
      if (/^h[1-6]$/.test(name) && heading) closeHeading();
      if (BLOCK.has(name)) {
        flush();
        text.push(" ");
      }
      let index = -1;
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k]!.name === name) {
          index = k;
          break;
        }
      }
      if (index >= 0) stack.length = index;
      continue;
    }

    const { name, attrs } = token;
    if (mount) mount.empty = false;
    // A body element closes an open head, as the browser does when </head> is missing.
    if ((name === "body" || !HEAD_ELEMENTS.has(name)) && stack.some((entry) => entry.name === "head")) {
      stack.length = stack.findIndex((entry) => entry.name === "head");
    }
    const state = flags();
    if (BLOCK.has(name)) flush();
    if (BLOCK.has(name) || name === "br" || name === "img") text.push(" ");
    if (/^h[1-6]$/.test(name)) {
      closeHeading();
      if (!state.hidden) heading = { level: Number(name[1]), text: "", chrome: state.chrome, article: state.article };
    }
    if (name === "html" && attrs.lang) out.lang = attrs.lang;
    if (name === "base" && attrs.href && base === url) base = resolveUrl(attrs.href, url) ?? url;
    if (name === "meta") {
      const key = (attrs.name ?? "").toLowerCase().trim();
      const property = (attrs.property ?? "").toLowerCase().trim();
      const content = attrs.content ?? "";
      if (key === "description" && out.description === null) out.description = content.replace(/\s+/g, " ").trim();
      if (key === "robots") out.robots.push(content);
      if (key === "googlebot") out.googlebot.push(content);
      if (key === "author" && content.trim()) out.authorMeta = content.trim();
      const og = property.startsWith("og:") ? property.slice(3) : null;
      if (og === "title" && out.og.title === null) out.og.title = content.trim();
      if (og === "description" && out.og.description === null) out.og.description = content.trim();
      if (og === "type" && out.og.type === null) out.og.type = content.trim();
      if (og === "url" && out.og.url === null) out.og.url = content.trim();
      if (og === "site_name" && out.og.siteName === null) out.og.siteName = content.trim();
      if ((og === "image" || og === "image:url" || og === "image:secure_url") && out.og.image === null)
        out.og.image = content.trim();
      if (property === "article:published_time" && content.trim()) out.articleMeta.published = content.trim();
      if (property === "article:modified_time" && content.trim()) out.articleMeta.modified = content.trim();
      if (property === "article:author" && content.trim()) out.articleMeta.author = content.trim();
    }
    if (name === "link") {
      const rel = tokensOf(attrs.rel);
      if (rel.includes("canonical"))
        out.canonicals.push({ href: attrs.href ?? "", url: resolveUrl(attrs.href ?? "", base) });
      if (rel.includes("author")) out.authorLink = true;
    }
    if (name === "a") {
      if (tokensOf(attrs.rel).includes("author")) out.authorLink = true;
      const target = attrs.href ? normalizeUrl(attrs.href.trim(), base) : null;
      if (target && /^https?:/i.test(target) && links.size < MAX_LINKS) links.add(target);
    }
    if (name === "script" && /application\/ld\+json/i.test(attrs.type ?? "")) pendingJsonLd = true;
    if (attrs.itemtype && !state.hidden) {
      for (const type of String(attrs.itemtype).split(/\s+/).filter(Boolean)) {
        const short = type.replace(/^https?:\/\/schema\.org\//i, "");
        if (short && !out.microdata.types.includes(short)) out.microdata.types.push(short);
      }
    }
    if (attrs.itemprop === "datePublished" || attrs.itemprop === "dateModified") out.microdata.date = true;
    if (attrs.itemprop === "author") out.microdata.author = true;
    if (tokensOf(attrs.class).some((cls) => /^(?:author|byline|autor|autora|post-author|entry-author)$/.test(cls)))
      out.authorClass = true;
    if (name === "time" && attrs.datetime) out.times.push(attrs.datetime);
    // Images inside noscript are copies for browsers without scripts or tracking pixels; a 1 px image is a pixel too.
    const pixel =
      /^[01](?:px)?$/.test(String(attrs.width ?? "").trim()) && /^[01](?:px)?$/.test(String(attrs.height ?? "").trim());
    if (name === "img" && !state.hidden && !pixel && !state.noscript) {
      out.images.count += 1;
      const role = (attrs.role ?? "").toLowerCase();
      const described =
        Object.hasOwn(attrs, "alt") ||
        attrs["aria-label"] ||
        attrs["aria-labelledby"] ||
        attrs.title ||
        role === "presentation" ||
        role === "none" ||
        attrs["aria-hidden"] === "true";
      if (!described) {
        out.images.withoutAlt += 1;
        if (out.images.samples.length < 3)
          out.images.samples.push(resolveUrl(attrs.src ?? attrs["data-src"] ?? "", base) ?? attrs.src ?? "");
      }
    }
    const resourceAttr =
      RESOURCE_ATTR[name] ?? (name === "link" && tokensOf(attrs.rel).includes("stylesheet") ? "href" : null);
    if (resourceAttr && /^http:\/\//i.test((attrs[resourceAttr] ?? "").trim()) && out.insecure.length < 5)
      out.insecure.push(attrs[resourceAttr]!.trim());
    if ((name === "ul" || name === "ol" || name === "dl") && !state.chrome && !state.hidden && state.list === 0) {
      out.lists += 1;
      out.blocks.push({ kind: "list" });
    }
    if (name === "table" && !state.chrome && !state.hidden && !stack.some((entry) => entry.name === "table")) {
      out.tables += 1;
      out.blocks.push({ kind: "table" });
    }

    if (VOID.has(name) || token.selfClosing) continue;
    if (!mount && attrs.id && MOUNT_IDS.has(attrs.id.toLowerCase())) mount = { name, id: attrs.id, empty: true };
    const role = (attrs.role ?? "").toLowerCase();
    const chrome =
      name === "nav" || name === "aside" || CHROME_ROLES.has(role) || (name === "footer" && !state.content);
    if (stack.length < 1000) stack.push({ name, chrome });
  }
  closeHeading();
  flush();
  out.words = words(text.join(""));
  out.links = [...links];
  if (out.blocks.length > 600) out.blocks.length = 600;
  return out;
}

/** The facts a check reads about dates and authorship, from every place a page can carry them. */
export function bylineOf(page: PageFacts): { date: string[]; author: string[] } {
  const ld = page.jsonld.filter((item) => item.ok);
  const ldDate = ld.some((item) => findProperty(item.data, ["datePublished", "dateModified"]) !== null);
  const ldAuthor = ld.some((item) => findProperty(item.data, ["author", "creator"]) !== null);
  const date: string[] = [];
  if (ldDate) date.push("dados estruturados");
  if (page.articleMeta.published || page.articleMeta.modified) date.push("etiqueta article");
  if (page.times.length) date.push("elemento time");
  if (page.microdata.date) date.push("microdados");
  const author: string[] = [];
  if (ldAuthor) author.push("dados estruturados");
  if (page.authorMeta || page.articleMeta.author) author.push("etiqueta de autor");
  if (page.authorLink) author.push("link de autor");
  if (page.microdata.author) author.push("microdados");
  if (page.authorClass) author.push("assinatura na página");
  return { date, author };
}

/** Whether the page presents itself as an article: og:type article, an Article type, or its h1 inside `<article>`. */
export function isArticle(page: PageFacts): boolean {
  if (fold(page.og.type) === "article") return true;
  if (page.jsonld.some((item) => item.types.some((type) => ARTICLE_TYPES.has(type.toLowerCase())))) return true;
  return page.h1InArticle;
}

const RULE_NAMES = new Set(["max-snippet", "max-image-preview", "max-video-preview", "unavailable_after"]);

export type IndexingRules = {
  noindex: { rule: string; where: string }[];
  nosnippet: { rule: string; where: string }[];
  unavailable: { date: string; where: string }[];
};

/**
 * The robots rules that reach Google, from the meta tags (robots, googlebot)
 * and the X-Robots-Tag header (all of it, or the part for googlebot).
 */
export function indexingRules(page: PageFacts | null, headers: Record<string, string> = {}): IndexingRules {
  const found: { rule: string; where: string }[] = [];
  const add = (value: string, where: string) => {
    for (const part of String(value ?? "").split(",")) {
      const rule = part.trim().toLowerCase();
      if (rule) found.push({ rule, where });
    }
  };
  for (const content of page?.robots ?? []) add(content, "etiqueta robots");
  for (const content of page?.googlebot ?? []) add(content, "etiqueta googlebot");
  const header = headers["x-robots-tag"];
  if (header) {
    const unavailable = /unavailable_after\s*:\s*([^,]+(?:,\s*\d[^,]*)?)/i.exec(header);
    if (unavailable)
      found.push({ rule: `unavailable_after:${unavailable[1]!.trim()}`, where: "cabeçalho X-Robots-Tag" });
    let agent: string | null = null;
    for (const segment of header.replace(/unavailable_after\s*:\s*[^,]+(?:,\s*\d[^,]*)?/gi, "").split(",")) {
      let value = segment.trim();
      if (!value) continue;
      const prefix = /^([a-z0-9_-]+)\s*:\s*(.*)$/i.exec(value);
      if (prefix && !RULE_NAMES.has(prefix[1]!.toLowerCase())) {
        agent = prefix[1]!.toLowerCase();
        value = prefix[2] ?? "";
      }
      if (agent && agent !== "googlebot") continue;
      if (value) found.push({ rule: value.toLowerCase(), where: "cabeçalho X-Robots-Tag" });
    }
  }
  const noindex = found.filter((item) => item.rule === "noindex" || item.rule === "none");
  const nosnippet = found.filter((item) => item.rule === "nosnippet" || /^max-snippet\s*:\s*0$/.test(item.rule));
  const unavailable = found
    .map((item) => {
      const match = /^unavailable_after\s*:\s*(.+)$/.exec(item.rule);
      return match ? { date: match[1]!.trim(), where: item.where } : null;
    })
    .filter((item): item is { date: string; where: string } => item !== null);
  return { noindex, nosnippet, unavailable };
}

/** The canonical addresses an HTTP Link header carries. */
export function headerCanonicals(
  headers: Record<string, string>,
  base: string,
): { href: string; url: string | null }[] {
  const value = headers.link;
  if (!value) return [];
  const out: { href: string; url: string | null }[] = [];
  for (const part of value.split(/,(?=\s*<)/)) {
    const match = /<([^>]+)>\s*;(.*)$/.exec(part.trim());
    if (match && /rel\s*=\s*"?[^";]*\bcanonical\b/i.test(match[2]!)) {
      const url = normalizeUrl(match[1]!, base);
      if (url) out.push({ href: match[1]!, url });
    }
  }
  return out;
}
