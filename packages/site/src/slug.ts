/** A text without accents, in lower case, for addresses and for looking words up. */
export const fold = (value: string): string => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** A short name for an address: lower case, no accents, words joined by hyphens, up to 60 characters. */
export function slugOf(text: string): string {
  return fold(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}

/** The label of a subdomain: what slugOf gives, up to 40 characters, never empty. */
export function subdomainOf(name: string): string {
  const slug = slugOf(name).slice(0, 40).replace(/-+$/, "");
  return slug.length >= 2 ? slug : "escritorio";
}

/** A slug not yet in `taken`: the slug itself, else with -2, -3 and so on. */
export function uniqueSlug(base: string, taken: ReadonlySet<string>): string {
  const root = base || "pagina";
  if (!taken.has(root)) return root;
  for (let n = 2; ; n += 1) {
    const candidate = `${root}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** A path of the site: "/" or lower-case words joined by hyphens, in segments. */
export const PATH = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*)?$/;
