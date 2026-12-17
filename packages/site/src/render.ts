/**
 * The pages of the firm's site as static HTML: one file per page, the firm's colours, the system's fonts, no script,
 * no cookie, no tracker and no file from another host, so a page is read whole at its first byte (by a person, by
 * Google and by an AI that reads without running anything) and its Core Web Vitals depend only on the server.
 *
 * Every page has one h1, a title and a description of its own, a canonical address, real alternative text on every
 * image, and the WhatsApp button that opens the firm's conversation with a ready message saying the person came from
 * the site, so OneJur opens the funnel's card with the origin Site.
 */

import { paletteOf } from "@onejur/site/colour";
import { crumbName, escapeHtml, headTags } from "@onejur/site/head";
import { privacyContent } from "@onejur/site/privacy";
import type { ContentBlock, PageContent, SiteArticle, SiteFacts, SitePage } from "@onejur/site/types";

export interface SiteInput {
  facts: SiteFacts;
  /** The map, as mapPages gives it. */
  pages: readonly SitePage[];
  /** What OneJur's AI wrote for each page, by the page's key. */
  contents: ReadonlyMap<string, PageContent>;
}

export interface RenderOptions {
  origin: string;
  /** A preview: no search engine indexes it, and each block carries its key for the screen that rewrites it. */
  preview?: boolean;
}

/** The words the WhatsApp button writes for the person, which OneJur reads to open the card with the origin Site. */
export const SITE_GREETING = "Olá, vim pelo site do escritório.";

/** Whether the first message of a conversation is the site's greeting, whatever the person changed around it. */
export const isSiteGreeting = (text: string): boolean =>
  /vim pelo site/.test(text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase());

/** The link of the WhatsApp button: the firm's number and the greeting, with the area when the page is of one. */
export function whatsappHref(number: string, area?: string | null): string {
  const text = area ? `Olá, vim pelo site do escritório, pela página de ${area}.` : SITE_GREETING;
  return `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

/** "05/12/2026" from "2026-12-05". */
export const dateBr = (iso: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
};

/** "(62) 9 0000-0000" from "5562900000000"; any other number as its digits. */
export function phoneBr(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.length >= 12 && digits.startsWith("55")) digits = digits.slice(2);
  if (digits.length === 11) return `(${digits.slice(0, 2)}) ${digits[2]} ${digits.slice(3, 7)}-${digits.slice(7)}`;
  if (digits.length === 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return digits;
}

const e = escapeHtml;

/** A Brazilian number with its country code, for a tel: link. */
const telDigits = (value: string): string => {
  const digits = value.replace(/\D/g, "");
  return digits.length <= 11 ? `55${digits}` : digits;
};

const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter((word) => word.length > 2 || /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(word))
    .map((word) => word[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

/** The text of a page that OneJur's AI has not written yet: its name and the description of the map. */
function fallback(page: SitePage, facts: SiteFacts): PageContent {
  return { heading: crumbName(page, facts), lead: page.description, blocks: [], summary: null };
}

function styles(facts: SiteFacts): string {
  const p = paletteOf(facts.brand.colour);
  return `:root{--brand:${p.brand};--strong:${p.strong};--tint:${p.tint};--ink:${p.ink};--muted:${p.muted}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:var(--ink);background:#fff}
a{color:var(--strong)}a:focus-visible,.button:focus-visible{outline:3px solid var(--strong);outline-offset:3px}
img{max-width:100%;height:auto}
.skip{position:absolute;left:-999px;top:8px;background:#fff;padding:8px 12px;z-index:3}.skip:focus{left:8px}
.wrap{max-width:1040px;margin:0 auto;padding:0 20px}
.top{border-bottom:1px solid #e4e4e4;background:#fff}
.top .wrap{display:flex;align-items:center;gap:12px 24px;flex-wrap:wrap;min-height:68px;padding-top:10px;padding-bottom:10px}
.brand{display:flex;align-items:center;gap:10px;color:var(--ink);text-decoration:none;font-weight:700;font-size:18px}
.brand img{height:40px;width:auto}
.mark{width:38px;height:38px;border-radius:9px;background:var(--brand);color:#fff;display:grid;place-items:center;font-weight:700}
.menu{display:flex;flex-wrap:wrap;gap:6px 20px;margin-left:auto}
.menu a{color:var(--ink);text-decoration:none;padding:4px 0}
.menu a:hover{color:var(--strong)}
.menu a[aria-current=page]{color:var(--strong);font-weight:600;text-decoration:underline;text-underline-offset:5px}
.button{display:inline-block;background:var(--strong);color:#fff;padding:12px 22px;border-radius:9px;text-decoration:none;font-weight:600;line-height:1.3}
.button:hover{filter:brightness(.92)}
.top .button{display:none}
.hero{background:var(--tint);padding:52px 0 56px}
.eyebrow{color:var(--muted);font-size:15px;margin:0 0 10px;font-weight:600}
h1{font-size:clamp(28px,5vw,42px);line-height:1.18;margin:0 0 16px;max-width:820px}
h2{font-size:clamp(22px,3.4vw,28px);line-height:1.25;margin:0 0 18px}
h3{font-size:19px;line-height:1.35;margin:0 0 6px}
p{margin:0 0 14px}
.lead{font-size:19px;max-width:700px;margin:0 0 26px}
.band{padding:48px 0}.band+.band{border-top:1px solid #ececec}
.prose{max-width:720px}
.grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));padding:0;margin:0;list-style:none}
.card{border:1px solid #e2e2e2;border-radius:12px;padding:20px;background:#fff}
.card h3 a{color:var(--ink);text-decoration:none}.card h3 a:hover{color:var(--strong);text-decoration:underline}
.card p:last-child{margin-bottom:0}
.steps{list-style:none;padding:0;margin:0;display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));counter-reset:step}
.steps li{counter-increment:step;position:relative;padding-left:46px}
.steps li::before{content:counter(step);position:absolute;left:0;top:0;width:32px;height:32px;border-radius:50%;background:var(--tint);color:var(--strong);font-weight:700;display:grid;place-items:center}
.qa h3{margin-top:22px}
.people{display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));padding:0;margin:0;list-style:none}
.person{display:flex;gap:16px;align-items:center}
.avatar{width:72px;height:72px;border-radius:50%;object-fit:cover;flex:none;background:var(--tint);color:var(--strong);display:grid;place-items:center;font-weight:700;font-size:22px}
.muted{color:var(--muted)}.small{font-size:15px}
.contact{display:grid;grid-template-columns:max-content 1fr;gap:8px 20px;margin:0}
.contact dt{font-weight:600}.contact dd{margin:0}
.byline{color:var(--muted);font-size:15px;margin:0 0 22px}
.answer{font-size:19px}
.sources{padding-left:20px}
.note{background:var(--tint);border-radius:10px;padding:14px 16px;font-size:15px}
.bottom{background:#f5f5f5;color:#3d3d3d;font-size:15px;padding:32px 0 104px}
.bottom a{color:#2b2b2b}
.bottom .links{display:flex;flex-wrap:wrap;gap:6px 20px;margin-top:10px}
.float{position:fixed;right:16px;bottom:16px;z-index:2;box-shadow:0 6px 18px rgba(0,0,0,.2)}
@media (min-width:760px){.top .button{display:inline-block}.float{display:none}.bottom{padding-bottom:40px}}
@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}`;
}

/** The mark of the firm's tab: its first letter in its colour, drawn inline. */
function favicon(facts: SiteFacts): string {
  const letter = e((facts.firm.name.trim()[0] ?? "E").toUpperCase());
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${paletteOf(facts.brand.colour).brand}"/><text x="32" y="44" font-family="Arial,sans-serif" font-size="36" font-weight="700" fill="#fff" text-anchor="middle">${letter}</text></svg>`;
  return `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(svg)}">`;
}

function header(page: SitePage, input: SiteInput, wa: string | null): string {
  const { facts, pages } = input;
  const logo = facts.brand.logoPath
    ? `<img src="${e(facts.brand.logoPath)}" alt="${e(facts.firm.name)}"${facts.brand.logoSize ? ` width="${facts.brand.logoSize.width}" height="${facts.brand.logoSize.height}"` : ""}>`
    : `<span class="mark" aria-hidden="true">${e(initials(facts.firm.name).slice(0, 1) || "E")}</span><span>${e(facts.firm.name)}</span>`;
  const links: { href: string; label: string; current: boolean }[] = [];
  if (facts.areas.length > 0) links.push({ href: "/#areas", label: "Áreas", current: page.role === "area" });
  if (pages.some((p) => p.role === "equipe"))
    links.push({ href: "/equipe", label: "Equipe", current: page.role === "equipe" });
  if (pages.some((p) => p.role === "artigos"))
    links.push({ href: "/artigos", label: "Artigos", current: page.role === "artigos" || page.role === "artigo" });
  links.push({ href: "/contato", label: "Contato", current: page.role === "contato" });
  const menu = links
    .map((link) => `<a href="${link.href}"${link.current ? ` aria-current="page"` : ""}>${e(link.label)}</a>`)
    .join("");
  return `<header class="top"><div class="wrap"><a class="brand" href="/">${logo}</a><nav class="menu" aria-label="Menu">${menu}</nav>${
    wa ? `<a class="button" href="${e(wa)}" rel="noopener">Falar no WhatsApp</a>` : ""
  }</div></header>`;
}

function footer(input: SiteInput): string {
  const { firm } = input.facts;
  const society = firm.registration ? `Sociedade de advogados inscrita na ${firm.registration}` : null;
  const lines = [
    [e(firm.name), society ? e(society) : null, firm.cnpj ? `CNPJ ${e(firm.cnpj)}` : null].filter(Boolean).join(" · "),
    firm.address ? e(firm.address) : null,
  ].filter(Boolean);
  const links = [
    input.pages.some((p) => p.role === "vagas") ? `<a href="/trabalhe-conosco">Trabalhe conosco</a>` : null,
    `<a href="/privacidade">Privacidade</a>`,
  ].filter(Boolean);
  return `<footer class="bottom"><div class="wrap">${lines.map((line) => `<p>${line}</p>`).join("")}<nav class="links" aria-label="Rodapé">${links.join("")}</nav></div></footer>`;
}

function hero(
  content: PageContent,
  options: { eyebrow?: string | null; wa?: string | null; action?: { href: string; label: string } },
): string {
  const action = options.action
    ? `<a class="button" href="${e(options.action.href)}">${e(options.action.label)}</a>`
    : options.wa
      ? `<a class="button" href="${e(options.wa)}" rel="noopener">Falar no WhatsApp</a>`
      : "";
  return `<div class="hero"><div class="wrap">${options.eyebrow ? `<p class="eyebrow">${e(options.eyebrow)}</p>` : ""}<h1>${e(content.heading)}</h1>${
    content.lead ? `<p class="lead">${e(content.lead)}</p>` : ""
  }${action}</div></div>`;
}

const paragraphs = (text: string): string =>
  text
    .split(/\n{2,}|\r?\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${e(part)}</p>`)
    .join("");

const blockAttrs = (key: string, preview: boolean): string => (preview ? ` data-block="${e(key)}"` : "");

function block(item: ContentBlock, preview: boolean): string {
  const attrs = blockAttrs(item.key, preview);
  switch (item.kind) {
    case "text":
      return `<section class="band"${attrs}><div class="wrap prose">${item.heading ? `<h2>${e(item.heading)}</h2>` : ""}${item.paragraphs.map((text) => `<p>${e(text)}</p>`).join("")}</div></section>`;
    case "steps":
      return `<section class="band"${attrs}><div class="wrap"><h2>${e(item.heading)}</h2><ol class="steps">${item.steps
        .map((step) => `<li><h3>${e(step.title)}</h3><p>${e(step.text)}</p></li>`)
        .join("")}</ol></div></section>`;
    case "questions":
      return `<section class="band"${attrs}><div class="wrap prose qa"><h2>${e(item.heading)}</h2>${item.items
        .map((qa) => `<h3>${e(qa.question)}</h3>${paragraphs(qa.answer)}`)
        .join("")}</div></section>`;
  }
}

function areaCards(input: SiteInput): string {
  const cards = input.pages
    .filter((page) => page.role === "area")
    .map((page) => {
      const name = crumbName(page, input.facts);
      const summary = input.contents.get(page.key)?.summary;
      return `<li class="card"><h3><a href="${e(page.path)}">${e(name)}</a></h3>${summary ? `<p>${e(summary)}</p>` : ""}</li>`;
    });
  return cards.length
    ? `<section class="band" id="areas"><div class="wrap"><h2>Áreas</h2><ul class="grid">${cards.join("")}</ul></div></section>`
    : "";
}

function personCard(member: SiteFacts["team"][number]): string {
  const photo = member.photoPath
    ? `<img class="avatar" src="${e(member.photoPath)}" alt="Foto de ${e(member.name)}" width="72" height="72" loading="lazy" decoding="async">`
    : `<span class="avatar" aria-hidden="true">${e(initials(member.name))}</span>`;
  const detail = [member.title, member.areas.length ? member.areas.join(", ") : null].filter(Boolean).join(" · ");
  return `<li class="person">${photo}<div><h3>${e(member.name)}</h3>${detail ? `<p class="muted small">${e(detail)}</p>` : ""}${
    member.registrations.length ? `<p class="small">${e(member.registrations.join(" · "))}</p>` : ""
  }</div></li>`;
}

function articleCard(article: SiteArticle, path: string): string {
  return `<li class="card"><h3><a href="${e(path)}">${e(article.title)}</a></h3><p>${e(article.description)}</p><p class="muted small">${e(article.author.name)} · ${dateBr(article.published)}</p></li>`;
}

function contactList(facts: SiteFacts): string {
  const rows: [string, string][] = [];
  if (facts.whatsapp.number)
    rows.push([
      "WhatsApp",
      `<a href="${e(whatsappHref(facts.whatsapp.number))}" rel="noopener">${e(phoneBr(facts.whatsapp.number))}</a>`,
    ]);
  if (facts.firm.phone)
    rows.push(["Telefone", `<a href="tel:+${e(telDigits(facts.firm.phone))}">${e(phoneBr(facts.firm.phone))}</a>`]);
  if (facts.firm.email) rows.push(["E-mail", `<a href="mailto:${e(facts.firm.email)}">${e(facts.firm.email)}</a>`]);
  if (facts.firm.address) rows.push(["Endereço", e(facts.firm.address)]);
  if (facts.firm.hours) rows.push(["Horário", e(facts.firm.hours)]);
  return rows.length
    ? `<dl class="contact">${rows.map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join("")}</dl>`
    : "";
}

function pathOf(input: SiteInput, role: SitePage["role"], ref: string): string | null {
  return input.pages.find((page) => page.role === role && page.ref === ref)?.path ?? null;
}

function mainOf(page: SitePage, input: SiteInput, options: RenderOptions, wa: string | null): string {
  const { facts } = input;
  const preview = options.preview === true;
  const content =
    page.role === "privacidade" ? privacyContent(facts) : (input.contents.get(page.key) ?? fallback(page, facts));
  const blocks = content.blocks.map((item) => block(item, preview)).join("");
  switch (page.role) {
    case "inicio": {
      const team = facts.team.length
        ? `<section class="band"><div class="wrap"><h2>Equipe</h2><ul class="people">${facts.team.slice(0, 4).map(personCard).join("")}</ul>${
            facts.team.length > 4 ? `<p><a href="/equipe">Toda a equipe</a></p>` : ""
          }</div></section>`
        : "";
      const latest = [...facts.articles].sort((a, b) => b.published.localeCompare(a.published)).slice(0, 3);
      const articles = latest.length
        ? `<section class="band"><div class="wrap"><h2>Artigos</h2><ul class="grid">${latest
            .map((article) => articleCard(article, pathOf(input, "artigo", article.id) ?? "/artigos"))
            .join("")}</ul><p><a href="/artigos">Todos os artigos</a></p></div></section>`
        : "";
      const contact = contactList(facts);
      return `${hero(content, { wa })}${areaCards(input)}${blocks}${team}${articles}${
        contact ? `<section class="band"><div class="wrap"><h2>Contato</h2>${contact}</div></section>` : ""
      }`;
    }
    case "area": {
      const name = crumbName(page, facts);
      const area = facts.areas.find((item) => item.id === page.ref);
      return `${hero(content, { eyebrow: [name, facts.firm.city].filter(Boolean).join(" · "), wa: facts.whatsapp.number ? whatsappHref(facts.whatsapp.number, area?.name) : null })}${blocks}`;
    }
    case "equipe":
      return `${hero(content, {})}<section class="band"><div class="wrap"><ul class="people">${facts.team.map(personCard).join("")}</ul></div></section>${blocks}`;
    case "contato": {
      const list = contactList(facts);
      return `${hero(content, { wa })}${list ? `<section class="band"><div class="wrap">${list}</div></section>` : ""}${blocks}`;
    }
    case "vagas": {
      const cards = facts.vacancies
        .map((vacancy) => {
          const path = pathOf(input, "vaga", vacancy.id) ?? "/trabalhe-conosco";
          const line = [vacancy.city ?? facts.firm.city, vacancy.mode].filter(Boolean).join(" · ");
          return `<li class="card"><h3><a href="${e(path)}">${e(vacancy.title)}</a></h3>${line ? `<p class="muted small">${e(line)}</p>` : ""}</li>`;
        })
        .join("");
      return `${hero(content, {})}<section class="band"><div class="wrap"><ul class="grid">${cards}</ul></div></section>${blocks}`;
    }
    case "vaga": {
      const vacancy = facts.vacancies.find((item) => item.id === page.ref);
      if (!vacancy) return hero(content, {});
      const line = [
        vacancy.city ?? facts.firm.city,
        vacancy.mode,
        `aberta em ${dateBr(vacancy.posted)}`,
        vacancy.validThrough ? `até ${dateBr(vacancy.validThrough)}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      return `${hero(
        { heading: vacancy.title, lead: line, blocks: [], summary: null },
        { eyebrow: "Trabalhe conosco", action: { href: vacancy.applyUrl, label: "Candidatar-se" } },
      )}<section class="band"><div class="wrap prose">${paragraphs(vacancy.description)}<p><a class="button" href="${e(vacancy.applyUrl)}">Candidatar-se</a></p></div></section>`;
    }
    case "artigos": {
      const sorted = [...facts.articles].sort((a, b) => b.published.localeCompare(a.published));
      return `${hero(content, {})}<section class="band"><div class="wrap"><ul class="grid">${sorted
        .map((article) => articleCard(article, pathOf(input, "artigo", article.id) ?? "/artigos"))
        .join("")}</ul></div></section>${blocks}`;
    }
    case "artigo": {
      const article = facts.articles.find((item) => item.id === page.ref);
      if (!article) return hero(content, {});
      const area = article.areaId ? facts.areas.find((item) => item.id === article.areaId) : null;
      const by = [
        `Por ${article.author.name}${article.author.registration ? `, ${article.author.registration}` : ""}`,
        `publicado em ${dateBr(article.published)}`,
        article.updated && article.updated !== article.published ? `atualizado em ${dateBr(article.updated)}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      const sources = article.sources.length
        ? `<h2>Fontes</h2><ul class="sources">${article.sources
            .map(
              (source) =>
                `<li>${source.url ? `<a href="${e(source.url)}" rel="noopener">${e(source.name)}</a>` : e(source.name)}, ${dateBr(source.date)}</li>`,
            )
            .join("")}</ul>`
        : "";
      return `<article><div class="hero"><div class="wrap prose">${area ? `<p class="eyebrow">${e(area.name)}</p>` : ""}<h1>${e(article.title)}</h1><p class="byline">${e(by)}</p><div class="answer">${paragraphs(article.answer)}</div></div></div><div class="band"><div class="wrap prose">${article.sections
        .map((section) => `<h2>${e(section.question)}</h2>${paragraphs(section.answer)}`)
        .join(
          "",
        )}${sources}<p class="note">Este artigo explica o direito em termos gerais e não substitui a análise de um advogado sobre cada caso.</p></div></div></article>`;
    }
    case "privacidade":
      return `${hero(content, {})}${blocks}`;
  }
}

/** One page of the site, whole. */
export function renderPage(page: SitePage, input: SiteInput, options: RenderOptions): string {
  const { facts } = input;
  const wa = facts.whatsapp.number ? whatsappHref(facts.whatsapp.number) : null;
  const area = page.role === "area" ? facts.areas.find((item) => item.id === page.ref) : null;
  const pageWa = facts.whatsapp.number ? whatsappHref(facts.whatsapp.number, area?.name) : null;
  const theme = paletteOf(facts.brand.colour).brand;
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="${theme}">
<meta name="referrer" content="strict-origin-when-cross-origin">
${headTags(page, facts, { origin: options.origin, noindex: options.preview })}
${favicon(facts)}
<style>${styles(facts)}</style>
</head>
<body>
<a class="skip" href="#conteudo">Pular para o conteúdo</a>
${header(page, input, pageWa)}
<main id="conteudo">${mainOf(page, input, options, wa)}</main>
${footer(input)}
${pageWa ? `<a class="button float" href="${e(pageWa)}" rel="noopener">Falar no WhatsApp</a>` : ""}
</body>
</html>
`;
}

/** The page of an address the site does not have. */
export function renderNotFound(input: SiteInput): string {
  const page: SitePage = {
    key: "404",
    role: "privacidade",
    ref: null,
    path: "/404",
    title: `Página não encontrada · ${input.facts.firm.name}`,
    description: "O endereço aberto não existe neste site.",
  };
  const facts = input.facts;
  const wa = facts.whatsapp.number ? whatsappHref(facts.whatsapp.number) : null;
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${e(page.title)}</title>
${favicon(facts)}
<style>${styles(facts)}</style>
</head>
<body>
${header(page, input, wa)}
<main id="conteudo">${hero({ heading: "Página não encontrada", lead: "O endereço aberto não existe neste site.", blocks: [], summary: null }, { action: { href: "/", label: "Ir para o início" } })}</main>
${footer(input)}
</body>
</html>
`;
}
