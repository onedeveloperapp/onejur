import { Resolver } from "node:dns/promises";

import { type DnsReader, DnsUnavailableError, normalizeHost } from "@onejur/presence/types";

/**
 * The real `DnsReader` over node's resolver (`node:dns/promises`): the name
 * servers, the mail exchanges and the canonical names of a domain, each with
 * a deadline. A name that does not exist (NXDOMAIN, `ENOTFOUND`) or has no
 * record of the kind (`ENODATA`) answers an empty list; a timeout, a refusal
 * or a server failure is `DnsUnavailableError`, whose message never carries
 * the name.
 */

/** The part of node's `Resolver` this reader uses. Injected in tests, so they never touch the network. */
export type DnsResolverLike = {
  resolveNs(host: string): Promise<string[]>;
  resolveMx(host: string): Promise<{ exchange: string; priority: number }[]>;
  resolveCname(host: string): Promise<string[]>;
};

export type NodeDnsConfig = {
  resolver?: DnsResolverLike;
  /** Default 5 s per question. */
  timeoutMs?: number;
  /** The servers to ask, instead of the system's. */
  servers?: string[];
};

const EMPTY = new Set(["ENOTFOUND", "ENODATA", "ENONAME"]);

const tidy = (name: string) => String(name).trim().toLowerCase().replace(/\.$/, "");

export class NodeDnsReader implements DnsReader {
  private readonly resolver: DnsResolverLike;
  private readonly timeoutMs: number;

  constructor(config: NodeDnsConfig = {}) {
    this.timeoutMs = config.timeoutMs ?? 5_000;
    if (config.resolver) {
      this.resolver = config.resolver;
    } else {
      const resolver = new Resolver({ timeout: this.timeoutMs, tries: 2 });
      if (config.servers?.length) resolver.setServers(config.servers);
      this.resolver = resolver;
    }
  }

  private async ask<T>(question: () => Promise<T[]>): Promise<T[]> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error("timeout"), { code: "ETIMEOUT" })), this.timeoutMs);
    });
    try {
      return await Promise.race([question(), deadline]);
    } catch (error) {
      const code = String((error as { code?: unknown })?.code ?? "");
      if (EMPTY.has(code)) return [];
      throw new DnsUnavailableError(/^[A-Z_]+$/.test(code) ? code : "EUNKNOWN");
    } finally {
      clearTimeout(timer);
    }
  }

  async ns(host: string): Promise<string[]> {
    const name = normalizeHost(host);
    return (await this.ask(() => this.resolver.resolveNs(name))).map(tidy);
  }

  async mx(host: string): Promise<string[]> {
    const name = normalizeHost(host);
    const found = await this.ask(() => this.resolver.resolveMx(name));
    return [...found].sort((a, b) => a.priority - b.priority).map((entry) => tidy(entry.exchange));
  }

  async cname(host: string): Promise<string[]> {
    const name = normalizeHost(host);
    return (await this.ask(() => this.resolver.resolveCname(name))).map(tidy);
  }
}
