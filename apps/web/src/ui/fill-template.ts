// The values of an island's text, in the browser: the server already put the product's name in (words.ts, template),
// and an island fills only what it knows (a time, a count). A value it lacks leaves nothing behind, never "{name}".
export function fillTemplate(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{([a-z][a-zA-Z0-9]*)\}/gu, (_match, name: string) => String(values[name] ?? ""));
}
