// The text of the firm's site, read once and only where the person gave its address (parity ID-035; ONE's decision 5
// of 2026-11-20), for OneJur to write the firm's profile from. The address is a stranger's to the server: only http
// and https on their own ports, never an address of a private or reserved network, checked where the socket connects
// (the lookup the connection itself uses, so a name cannot lead elsewhere between a check and the read) and again at
// each redirect, at most three; a few seconds and a few hundred kilobytes at most; only a page's text kept (no
// script, no style, no mark), cut to a size the model reads. Never throws: null when it could not be read.
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP, type LookupFunction } from "node:net";

const MOST_BYTES = 600_000;
const MOST_CHARS = 8000;
const TIMEOUT_MS = 8000;
const MOST_HOPS = 3;

/** Whether an IP address is of a private, local or reserved network: never one the server reads. */
export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const [a, b] = address.split(".").map(Number) as [number, number];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (version === 6) {
    const lower = address.toLowerCase();
    if (lower === "::" || lower === "::1") return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
    if (mapped) return isPrivateAddress(mapped[1]!);
    return /^(fc|fd|fe8|fe9|fea|feb|ff|64:ff9b:|2002:)/.test(lower);
  }
  return true;
}

/** The text a page shows, as plain words, cut to what the model reads. */
export function siteTextOf(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|section|article|header|footer|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(
      /&(nbsp|amp|lt|gt|quot|#39|apos);/g,
      (_, entity: string) =>
        ({ nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'" })[entity] ?? " ",
    )
    .replace(/&#(\d{1,7});/g, (_, code: string) => {
      const point = Number(code);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : " ";
    })
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim()
    .slice(0, MOST_CHARS);
}

/** Whether an address may be asked at all: http or https, its own port, no credentials, an IP of no private network. */
export function askable(address: URL): boolean {
  if (address.protocol !== "https:" && address.protocol !== "http:") return false;
  if (address.port && address.port !== "80" && address.port !== "443") return false;
  if (address.username || address.password) return false;
  const host = address.hostname.replace(/^\[|\]$/g, "");
  return !isIP(host) || !isPrivateAddress(host);
}

/** The lookup the socket uses: every address a name leads to must be of no private network, or the connection fails. */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true, verbatim: true }, (error, found) => {
    if (error) return callback(error, "", 4);
    const addresses = (found as unknown as LookupAddress[]) ?? [];
    if (addresses.length === 0 || addresses.some((entry) => isPrivateAddress(entry.address))) {
      return callback(Object.assign(new Error("address_refused"), { code: "EREFUSED" }), "", 4);
    }
    if ((options as { all?: boolean }).all) return (callback as unknown as AllCallback)(null, addresses);
    const first = addresses[0]!;
    return callback(null, first.address, first.family);
  });
};
type AllCallback = (error: NodeJS.ErrnoException | null, addresses: LookupAddress[]) => void;

interface Answer {
  status: number;
  location: string | null;
  type: string;
  body: Buffer;
}

/** One request, with the safe lookup, the timeout and the cut; null where it failed. */
function ask(address: URL): Promise<Answer | null> {
  return new Promise((resolve) => {
    const send = address.protocol === "https:" ? httpsRequest : httpRequest;
    let settled = false;
    const done = (value: Answer | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const req = send(
      address,
      {
        method: "GET",
        lookup: safeLookup,
        timeout: TIMEOUT_MS,
        headers: { accept: "text/html,text/plain", "user-agent": "Mozilla/5.0 (compatible; leitor-de-site)" },
      },
      (res: IncomingMessage) => {
        const status = res.statusCode ?? 0;
        const location = typeof res.headers.location === "string" ? res.headers.location : null;
        const type = String(res.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          res.resume();
          return done({ status, location, type, body: Buffer.alloc(0) });
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.byteLength;
          chunks.push(chunk);
          if (size >= MOST_BYTES) {
            res.destroy();
            done({ status, location, type, body: Buffer.concat(chunks).subarray(0, MOST_BYTES) });
          }
        });
        res.on("end", () => done({ status, location, type, body: Buffer.concat(chunks) }));
        res.on("error", () => done(null));
      },
    );
    const timer = setTimeout(() => {
      req.destroy();
      done(null);
    }, TIMEOUT_MS * 2);
    req.on("timeout", () => req.destroy());
    req.on("error", () => done(null));
    req.on("close", () => clearTimeout(timer));
    req.end();
  });
}

/** The text of the firm's site, or null where it could not be read (refused, out of reach, not a page). */
export async function readSiteText(url: string): Promise<string | null> {
  let address: URL;
  try {
    address = new URL(url);
  } catch {
    return null;
  }
  for (let hop = 0; hop <= MOST_HOPS; hop += 1) {
    if (!askable(address)) return null;
    const answer = await ask(address).catch(() => null);
    if (!answer) return null;
    if (answer.status >= 300 && answer.status < 400) {
      if (!answer.location) return null;
      try {
        address = new URL(answer.location, address);
      } catch {
        return null;
      }
      continue;
    }
    if (answer.status < 200 || answer.status >= 300) return null;
    if (!/text\/(html|plain)/i.test(answer.type)) return null;
    const text = siteTextOf(new TextDecoder("utf-8", { fatal: false }).decode(answer.body));
    return text || null;
  }
  return null;
}
