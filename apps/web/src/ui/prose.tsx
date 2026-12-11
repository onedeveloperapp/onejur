// A long text a person wrote in plain marks (a legal text, parity OP-024; the help and the blog of F8): headings,
// paragraphs, lists, bold and links, read as data and drawn by React, so nothing in it ever runs as HTML. A mark it
// does not know stays as it was typed.
import type { ReactNode } from "react";
import { cn } from "./cn.ts";

export type Block = { kind: "h2" | "h3" | "p"; text: string } | { kind: "ul" | "ol"; items: string[] };

/** The blocks of a text: "## " and "### " open a heading, "- " and "1. " a list, and a blank line ends a paragraph. */
export function parseProse(source: string): Block[] {
  const blocks: Block[] = [];
  let open: string[] = [];
  const close = () => {
    if (open.length > 0) blocks.push({ kind: "p", text: open.join(" ") });
    open = [];
  };
  for (const raw of source.replace(/\r\n?/gu, "\n").split("\n")) {
    const line = raw.trim();
    const heading = /^(#{1,3})\s+(.+)$/u.exec(line);
    const item = /^(?:([-*])|(\d{1,3})[.)])\s+(.+)$/u.exec(line);
    if (line === "") close();
    else if (heading) {
      close();
      blocks.push({ kind: heading[1] === "###" ? "h3" : "h2", text: heading[2] ?? "" });
    } else if (item) {
      close();
      const kind = item[1] ? "ul" : "ol";
      const last = blocks.at(-1);
      const text = item[3] ?? "";
      if (last?.kind === kind && "items" in last) last.items.push(text);
      else blocks.push({ kind, items: [text] });
    } else open.push(line);
  }
  close();
  return blocks;
}

const INLINE = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(((?:https:\/\/|mailto:|\/(?!\/))[^\s)]+)\)/gu;

/** A line with its bold words and its links; an address that is neither https, an e-mail nor a page here stays text. */
function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let from = 0;
  for (const match of text.matchAll(INLINE)) {
    if (match.index > from) parts.push(text.slice(from, match.index));
    parts.push(
      match[1] ? (
        <strong key={match.index}>{match[1]}</strong>
      ) : (
        <a key={match.index} href={match[3]}>
          {match[2]}
        </a>
      ),
    );
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

export function Prose({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn("text-text-secondary-dark flex flex-col gap-3 text-base wrap-anywhere", className)}>
      {parseProse(text).map((block, index) => {
        if (block.kind === "h2") {
          return (
            <h2 key={index} className="text-text-primary mt-3 text-lg font-bold">
              {inline(block.text)}
            </h2>
          );
        }
        if (block.kind === "h3") {
          return (
            <h3 key={index} className="text-text-primary mt-1 text-base font-bold">
              {inline(block.text)}
            </h3>
          );
        }
        if (!("items" in block)) return <p key={index}>{inline(block.text)}</p>;
        const items = block.items.map((item, at) => <li key={at}>{inline(item)}</li>);
        return block.kind === "ul" ? (
          <ul key={index} className="flex list-disc flex-col gap-1 pl-5">
            {items}
          </ul>
        ) : (
          <ol key={index} className="flex list-decimal flex-col gap-1 pl-5">
            {items}
          </ol>
        );
      })}
    </div>
  );
}
