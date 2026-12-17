// The readers of the outside for the firm's site (parity MK-055, MK-061; @onejur/presence): the guarded fetcher that
// reads a site as a crawler does (never a private network), Google's PageSpeed (with the platform's key when it has one,
// PAGESPEED_API_KEY; without it, Google's lower limit), and the public resolvers OneJur asks, never the server's own,
// so a firm's domain is read as its visitors see it. One set per process; the seam tests put their own.
import { NodeDnsReader } from "@onejur/presence/providers/dns";
import { HttpPageFetcher } from "@onejur/presence/providers/http";
import { PageSpeedProvider } from "@onejur/presence/providers/pagespeed";
import type { DnsReader, PageFetcher, SpeedProvider } from "@onejur/presence/types";

export interface PresenceReaders {
  fetcher: PageFetcher;
  dns: DnsReader;
  speed: SpeedProvider;
}

/** The public resolvers OneJur asks. */
const RESOLVERS = ["1.1.1.1", "8.8.8.8"];

let made: PresenceReaders | null = null;
let replaced: PresenceReaders | null = null;

export function presenceReaders(): PresenceReaders {
  if (replaced) return replaced;
  made ??= {
    fetcher: new HttpPageFetcher(),
    dns: new NodeDnsReader({ servers: RESOLVERS }),
    // Each of Google's two measures under 90 seconds: the reading's job holds its lease for seven minutes.
    speed: new PageSpeedProvider({ apiKey: process.env.PAGESPEED_API_KEY?.trim() || null, timeoutMs: 90_000 }),
  };
  return made;
}

/** Only the seam tests put readers of their own; null goes back to the real ones. */
export function replacePresenceReaders(next: PresenceReaders | null): void {
  replaced = next;
}
