import { describe, expect, it } from "vitest";
import { baseOf, dnsProviderOf, domainState, entryNameOf } from "./site-domain.ts";

const target = "prado.sites.onejur.test";

describe("the firm's own domain", () => {
  it("edits the domain without its www, the entry named www", () => {
    expect(baseOf("www.prado.adv.br")).toBe("prado.adv.br");
    expect(entryNameOf("www.prado.adv.br")).toBe("www");
    expect(entryNameOf("site.prado.adv.br")).toBe("site");
  });

  it("names who serves the DNS, or the name server's own domain", () => {
    expect(dnsProviderOf(["a.dns.br", "b.dns.br"])).toBe("Registro.br");
    expect(dnsProviderOf(["ns1.example.test", "lara.ns.cloudflare.com"])).toBe("Cloudflare");
    expect(dnsProviderOf(["ns1.provedor.test"])).toBe("provedor.test");
    expect(dnsProviderOf([])).toBeNull();
  });

  it("points once its CNAME names the site's label, and is live once the site answers there", () => {
    expect(domainState({ cnames: [`${target}.`], homeStatus: null }, target)).toEqual({
      state: "pointing",
      problem: null,
      seen: null,
    });
    expect(domainState({ cnames: [target], homeStatus: 525 }, target).state).toBe("pointing");
    expect(domainState({ cnames: [target], homeStatus: 200 }, target).state).toBe("live");
  });

  it("waits, saying why: it points elsewhere, or it has no entry yet", () => {
    expect(domainState({ cnames: ["prado.wixdns.test"], homeStatus: null }, target)).toEqual({
      state: "waiting",
      problem: "elsewhere",
      seen: "prado.wixdns.test",
    });
    expect(domainState({ cnames: [], homeStatus: null }, target)).toEqual({
      state: "waiting",
      problem: "no_answer",
      seen: null,
    });
  });

  it("never says it points, nor blames the firm, while the sites' domain is not given", () => {
    expect(domainState({ cnames: ["prado.sites.onejur.test"], homeStatus: 200 }, null)).toEqual({
      state: "waiting",
      problem: null,
      seen: "prado.sites.onejur.test",
    });
  });
});
