/**
 * The words of the firm's site, before a person reads them: the OAB's rule for a firm's content, the same one the
 * posts are checked with (`@onejur/rules/publicity`, Provimento 205/2021), and OneJur's own rules of copy (no dash, no
 * exclamation mark, no emoji).
 *
 * A site is where a person reaches the firm by their own choice, so the rule reads its pages as a "page": the
 * call to reach the firm, which a social post may not carry until the legal opinion, is not read here. Price,
 * persuasion, a specialty, incitement, results, a client's case and a promise are.
 */

import { checkPublicity, type PublicityFinding } from "@onejur/rules/publicity";
import type { PageContent, SiteArticle, SitePage } from "@onejur/site/types";

export interface CopyFinding extends PublicityFinding {
  /** Where it was found: "title", "description", "heading", "lead", "summary" or a block's key. */
  where: string;
}

const read = (where: string, text: string | null | undefined): CopyFinding[] =>
  text ? checkPublicity(text, { kind: "page" }).findings.map((finding) => ({ ...finding, where })) : [];

/** What the rule finds in one text of the site. */
export const checkSiteText = (text: string): PublicityFinding[] => checkPublicity(text, { kind: "page" }).findings;

/** What the rule finds in a page: its head and every block OneJur's AI wrote. */
export function checkPageCopy(
  page: Pick<SitePage, "title" | "description">,
  content: PageContent | null,
): CopyFinding[] {
  const findings = [...read("title", page.title), ...read("description", page.description)];
  if (!content) return findings;
  findings.push(
    ...read("heading", content.heading),
    ...read("lead", content.lead),
    ...read("summary", content.summary),
  );
  for (const block of content.blocks) findings.push(...read(block.key, blockText(block)));
  return findings;
}

/** What the rule finds in an article, section by section. */
export function checkArticleCopy(
  article: Pick<SiteArticle, "title" | "description" | "answer" | "sections">,
): CopyFinding[] {
  const findings = [
    ...read("title", article.title),
    ...read("description", article.description),
    ...read("answer", article.answer),
  ];
  article.sections.forEach((section, index) =>
    findings.push(...read(`section-${index + 1}`, `${section.question}\n${section.answer}`)),
  );
  return findings;
}

/** Every word a block shows, in its reading order. */
export function blockText(block: PageContent["blocks"][number]): string {
  switch (block.kind) {
    case "text":
      return [block.heading, ...block.paragraphs].filter(Boolean).join("\n");
    case "steps":
      return [block.heading, ...block.steps.flatMap((step) => [step.title, step.text])].join("\n");
    case "questions":
      return [block.heading, ...block.items.flatMap((item) => [item.question, item.answer])].join("\n");
  }
}

const EMOJI = /\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]|\u{FE0F}|\u{200D}/gu;

/**
 * OneJur's rules of copy applied to a text OneJur's AI wrote, before anybody reads it: a dash between words becomes a comma,
 * an exclamation mark a full stop, an emoji goes away, and the spaces close up. What the AI was asked to avoid and
 * still wrote is mended here rather than shown.
 */
export function tidyCopy(text: string): string {
  return text
    .replace(EMOJI, "")
    .replace(/(\d)\s*[–—]\s*(\d)/g, "$1 a $2")
    .replace(/\s*[–—]\s*/g, ", ")
    .replace(/!+/g, ".")
    .replace(/,\s*([.,;:])/g, "$1")
    .replace(/\.{2,}/g, ".")
    .replace(/[ \t]+/g, " ")
    .replace(/ +([.,;:])/g, "$1")
    .replace(/^[ ,]+|[ ,]+$/gm, "")
    .trim();
}

/** A page's content with every text mended by tidyCopy. */
export function tidyContent(content: PageContent): PageContent {
  return {
    heading: tidyCopy(content.heading),
    lead: tidyCopy(content.lead),
    summary: content.summary === null ? null : tidyCopy(content.summary),
    blocks: content.blocks.map((block) => {
      switch (block.kind) {
        case "text":
          return {
            ...block,
            heading: block.heading === null ? null : tidyCopy(block.heading),
            paragraphs: block.paragraphs.map(tidyCopy),
          };
        case "steps":
          return {
            ...block,
            heading: tidyCopy(block.heading),
            steps: block.steps.map((s) => ({ title: tidyCopy(s.title), text: tidyCopy(s.text) })),
          };
        case "questions":
          return {
            ...block,
            heading: tidyCopy(block.heading),
            items: block.items.map((item) => ({ question: tidyCopy(item.question), answer: tidyCopy(item.answer) })),
          };
      }
    }),
  };
}
