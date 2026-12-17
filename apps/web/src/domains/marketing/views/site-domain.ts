// The firm's own domain for its site (parity MK-061): the firm points one name, www, to its site's label on the
// platform's domain with a CNAME entry, and never changes its name servers, so its e-mail and everything else on the
// domain stay as they are. Pure: what a reading of the DNS says, and where the domain stands from it.

/** The domain whose entries the firm edits: the name without its www. */
export const baseOf = (host: string): string => host.replace(/^www\./u, "");

/** The label the firm writes in its entry: the name before the domain ("www"). */
export const entryNameOf = (host: string): string => {
  const base = baseOf(host);
  const label = host.slice(0, host.length - base.length).replace(/\.$/u, "");
  return label || host.split(".")[0] || host;
};

/** Who serves a domain's DNS, by its name servers, for the guide of where to write the entry. */
const PROVIDERS: readonly [RegExp, string][] = [
  [/(^|\.)dns\.br$/u, "Registro.br"],
  [/(^|\.)cloudflare\.com$/u, "Cloudflare"],
  [/(^|\.)(domaincontrol|secureserver)\.net$/u, "GoDaddy"],
  [/(^|\.)hostgator\.com(\.br)?$/u, "HostGator"],
  [/(^|\.)(locaweb\.com\.br|locaweb\.net)$/u, "Locaweb"],
  [/(^|\.)(registrar-servers|namecheaphosting)\.com$/u, "Namecheap"],
  [/(^|\.)awsdns-\d+\.(com|net|org|co\.uk)$/u, "Amazon Route 53"],
  [/(^|\.)googledomains\.com$|(^|\.)google\.com$/u, "Google"],
  [/(^|\.)hostinger\.(com|com\.br)$|(^|\.)dns-parking\.com$/u, "Hostinger"],
  [/(^|\.)kinghost\.net$/u, "KingHost"],
  [/(^|\.)uolhost\.com\.br$/u, "UOL Host"],
  [/(^|\.)wixdns\.net$/u, "Wix"],
];

/** The provider's name, or the first name server's own domain when OneJur does not know it; null with none. */
export function dnsProviderOf(nameServers: readonly string[]): string | null {
  for (const server of nameServers) {
    const found = PROVIDERS.find(([pattern]) => pattern.test(server));
    if (found) return found[1];
  }
  const first = nameServers[0];
  return first ? first.split(".").slice(-2).join(".").slice(0, 80) : null;
}

export interface DomainReading {
  /** What the name answered for its CNAME, lower case. Empty when it has none. */
  cnames: readonly string[];
  /** The status of the site's home page by the name, or null when it was not asked (the name does not point yet). */
  homeStatus: number | null;
}

export interface DomainState {
  state: "waiting" | "pointing" | "live";
  problem: "elsewhere" | "no_answer" | null;
  /** What OneJur saw, said to the firm when the name points elsewhere. */
  seen: string | null;
}

/**
 * Where the domain stands: pointing once its CNAME names the site's label on the platform's domain, live once the site
 * also answers there over HTTPS (the certificate made); waiting otherwise, with why: it points elsewhere, or it has no
 * entry yet. With no platform's domain given (target null), the name is read and never said to point.
 */
export function domainState(reading: DomainReading, target: string | null): DomainState {
  const names = reading.cnames.map((name) => name.toLowerCase().replace(/\.$/u, ""));
  if (target && names.includes(target)) {
    const live = reading.homeStatus !== null && reading.homeStatus >= 200 && reading.homeStatus < 400;
    return { state: live ? "live" : "pointing", problem: null, seen: null };
  }
  if (!target) return { state: "waiting", problem: null, seen: names.join(", ").slice(0, 300) || null };
  if (names.length > 0) return { state: "waiting", problem: "elsewhere", seen: names.join(", ").slice(0, 300) };
  return { state: "waiting", problem: "no_answer", seen: null };
}
