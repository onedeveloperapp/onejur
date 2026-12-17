import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

import type { FetchError } from "@onejur/presence/types";

/**
 * The guard that keeps a diagnosis from reading anything but the public web.
 * A firm types its site's address; OneJur's server then GETs it and every address
 * a redirect names. Without a guard that is a door into OneJur's own network (the
 * cloud's metadata service at 169.254.169.254, a database on 10.x, the server
 * itself on 127.0.0.1). So, before each hop:
 *
 * - only http and https, and no user or password in the address;
 * - a host that is an IP literal must be public;
 * - a name is resolved, and every address it resolves to must be public
 *   (one private address among public ones refuses the whole name);
 *
 * and at the connection itself (`pinnedLookup`), the name is resolved again
 * and checked again, so a DNS answer that changes between the check and the
 * connection (DNS rebinding) cannot reach a private address.
 *
 * Refused: loopback, private (RFC 1918), link-local, CGNAT (100.64/10),
 * multicast, unspecified, reserved (240/4, broadcast), the IETF and
 * benchmarking blocks; IPv6 loopback, unspecified, ULA (fc00::/7), link-local
 * (fe80::/10), site-local (fec0::/10), multicast (ff00::/8), and an IPv4
 * address carried inside IPv6 (mapped, compatible, translated, NAT64, 6to4)
 * when that address is refused.
 */

export type ResolvedAddress = { address: string; family: number };

/** Every address a name resolves to. Injected in tests, so they never touch the network. */
export type LookupAll = (hostname: string) => Promise<ResolvedAddress[]>;

/** The system's resolver, every address, in the order it gives them. */
export const systemLookup: LookupAll = (hostname) => dnsLookup(hostname, { all: true, verbatim: true });

/** The code a refused address carries when the connection is refused at its lookup. */
export const BLOCKED_CODE = "E_BLOCKED_ADDRESS";

const BLOCKED: FetchError = {
  code: "blocked_address",
  message: "o endereço leva a uma rede interna, que a conferência não abre",
};

/** [first address as a number, prefix length]. */
const V4_BLOCKED: [number, number][] = (
  [
    ["0.0.0.0", 8], // this network, unspecified
    ["10.0.0.0", 8], // private
    ["100.64.0.0", 10], // CGNAT
    ["127.0.0.0", 8], // loopback
    ["169.254.0.0", 16], // link-local, the cloud's metadata service
    ["172.16.0.0", 12], // private
    ["192.0.0.0", 24], // IETF protocol assignments
    ["192.168.0.0", 16], // private
    ["198.18.0.0", 15], // benchmarking
    ["224.0.0.0", 4], // multicast
    ["240.0.0.0", 4], // reserved, and the broadcast address
  ] as [string, number][]
).map(([address, prefix]) => [parseV4(address) ?? 0, prefix]);

/** An IPv4 address as an unsigned 32-bit number, or null. */
function parseV4(text: string): number | null {
  const parts = text.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const byte = Number(part);
    if (byte > 255) return null;
    value = value * 256 + byte;
  }
  return value;
}

function v4Blocked(value: number): boolean {
  return V4_BLOCKED.some(([base, prefix]) => {
    const size = 2 ** (32 - prefix);
    return value >= base && value < base + size;
  });
}

/** An IPv6 address as its eight 16-bit groups, or null. The zone (`%eth0`) is dropped. */
function parseV6(text: string): number[] | null {
  let source = text.split("%")[0]!.toLowerCase();
  const lastColon = source.lastIndexOf(":");
  const tail = source.slice(lastColon + 1);
  if (tail.includes(".")) {
    const v4 = parseV4(tail);
    if (v4 === null) return null;
    source = `${source.slice(0, lastColon + 1)}${Math.floor(v4 / 65536).toString(16)}:${(v4 % 65536).toString(16)}`;
  }
  const halves = source.split("::");
  if (halves.length > 2) return null;
  const groupsOf = (part: string) => (part === "" ? [] : part.split(":"));
  const left = groupsOf(halves[0]!);
  const right = halves.length === 2 ? groupsOf(halves[1]!) : [];
  const missing = 8 - left.length - right.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const all = [...left, ...Array.from({ length: halves.length === 2 ? missing : 0 }, () => "0"), ...right];
  const groups: number[] = [];
  for (const group of all) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    groups.push(Number.parseInt(group, 16));
  }
  return groups.length === 8 ? groups : null;
}

function v6Blocked(groups: number[]): boolean {
  const [a, b, c, d, e, f, g, h] = groups as [number, number, number, number, number, number, number, number];
  const embedded = (high: number, low: number) => v4Blocked(high * 65536 + low);
  // ::/96 holds ::, ::1 and the deprecated IPv4-compatible addresses: judged by the IPv4 they carry
  if (a === 0 && b === 0 && c === 0 && d === 0 && e === 0 && f === 0) return embedded(g, h);
  // ::ffff:a.b.c.d (mapped) and ::ffff:0:a.b.c.d (translated)
  if (a === 0 && b === 0 && c === 0 && d === 0 && e === 0 && f === 0xffff) return embedded(g, h);
  if (a === 0 && b === 0 && c === 0 && d === 0 && e === 0xffff && f === 0) return embedded(g, h);
  // NAT64, the well-known prefix 64:ff9b::/96 and the local-use 64:ff9b:1::/48
  if (a === 0x64 && b === 0xff9b && c === 0 && d === 0 && e === 0 && f === 0) return embedded(g, h);
  if (a === 0x64 && b === 0xff9b && c === 1) return true;
  // 6to4, 2002:AABB:CCDD::/48 carries AA.BB.CC.DD
  if (a === 0x2002) return embedded(b, c);
  if ((a & 0xfe00) === 0xfc00) return true; // ULA fc00::/7
  if ((a & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
  if ((a & 0xffc0) === 0xfec0) return true; // site-local fec0::/10
  if ((a & 0xff00) === 0xff00) return true; // multicast ff00::/8
  return false;
}

/** Whether an IP address must never be read. Anything that is not an IP address is refused too. */
export function isBlockedIp(address: string): boolean {
  const text = String(address ?? "")
    .trim()
    .replace(/^\[|\]$/g, "");
  const family = isIP(text.split("%")[0]!);
  if (family === 4) {
    const value = parseV4(text);
    return value === null || v4Blocked(value);
  }
  if (family === 6) {
    const groups = parseV6(text);
    return groups === null || v6Blocked(groups);
  }
  return true;
}

/** The host of a URL without the brackets of an IPv6 literal nor the final dot of a fully qualified name (`localhost.`). */
function hostOf(url: URL): string {
  return url.hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "")
    .toLowerCase();
}

/**
 * What can be refused without asking the DNS: the scheme, a user or password
 * in the address, an IP literal in a refused range, and the names that are
 * always this machine (`localhost`, `*.localhost`). The WHATWG URL parser has
 * already written an IPv4 in hex or as one number (0x7f.1, 2130706433) as
 * the dotted address it is.
 */
export function guardLiteral(url: URL): FetchError | null {
  if (url.protocol !== "http:" && url.protocol !== "https:")
    return { code: "not_http", message: "o endereço não é http nem https" };
  if (url.username || url.password)
    return { code: "invalid_url", message: "o endereço traz usuário e senha, que a conferência não usa" };
  const host = hostOf(url);
  if (!host) return { code: "invalid_url", message: "o endereço não é válido" };
  if (isIP(host.split("%")[0]!)) return isBlockedIp(host) ? BLOCKED : null;
  if (host === "localhost" || host.endsWith(".localhost")) return BLOCKED;
  return null;
}

/**
 * The whole check of one hop: the literal one, then the name resolved and
 * every address it gives checked. Null when the hop may be read.
 */
export async function guardUrl(url: URL, lookup: LookupAll = systemLookup): Promise<FetchError | null> {
  const literal = guardLiteral(url);
  if (literal) return literal;
  const host = hostOf(url);
  if (isIP(host)) return null;
  let addresses: ResolvedAddress[];
  try {
    addresses = await lookup(host);
  } catch {
    return { code: "dns", message: "o domínio não foi encontrado" };
  }
  if (!addresses.length) return { code: "dns", message: "o domínio não foi encontrado" };
  return addresses.some((entry) => isBlockedIp(entry.address)) ? BLOCKED : null;
}

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address?: string | ResolvedAddress[],
  family?: number,
) => void;

/**
 * A `lookup` for `net.connect` (and so for `http.request`) that resolves the
 * name with `lookup` and refuses, at the connection itself, any answer with a
 * refused address. It answers in both of node's forms: one address, or all of
 * them when node asks with `{ all: true }` (as it does to try IPv4 and IPv6).
 */
export function pinnedLookup(lookup: LookupAll = systemLookup) {
  return (hostname: string, options: unknown, callback?: LookupCallback): void => {
    const done = (typeof options === "function" ? options : callback) as LookupCallback;
    const wanted =
      typeof options === "object" && options !== null ? (options as { all?: boolean; family?: number | string }) : {};
    const refuse = () => done(Object.assign(new Error("refused address"), { code: BLOCKED_CODE }));
    if (isIP(hostname)) {
      if (isBlockedIp(hostname)) return refuse();
      const family = isIP(hostname);
      return wanted.all ? done(null, [{ address: hostname, family }]) : done(null, hostname, family);
    }
    lookup(hostname).then(
      (found) => {
        if (!found.length) return done(Object.assign(new Error("not found"), { code: "ENOTFOUND" }));
        if (found.some((entry) => isBlockedIp(entry.address))) return refuse();
        const family =
          wanted.family === 4 || wanted.family === "IPv4" ? 4 : wanted.family === 6 || wanted.family === "IPv6" ? 6 : 0;
        const usable = family ? found.filter((entry) => entry.family === family) : found;
        if (!usable.length) return done(Object.assign(new Error("not found"), { code: "ENOTFOUND" }));
        if (wanted.all) return done(null, usable);
        return done(null, usable[0]!.address, usable[0]!.family);
      },
      () => done(Object.assign(new Error("not found"), { code: "ENOTFOUND" })),
    );
  };
}
