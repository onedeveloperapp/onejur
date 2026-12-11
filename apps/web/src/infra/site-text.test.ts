// The reader of the firm's site: what it refuses to ask, and the text it keeps of a page.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { askable, isPrivateAddress, readSiteText, siteTextOf } from "./site-text.ts";

describe("the reader of the firm's site", () => {
  it("knows the private, local and reserved networks", () => {
    for (const address of [
      "10.0.0.1",
      "127.0.0.1",
      "169.254.169.254",
      "172.16.0.1",
      "192.168.1.1",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:10.0.0.1",
      "nome",
    ]) {
      expect(isPrivateAddress(address), address).toBe(true);
    }
    expect(isPrivateAddress("8.8.8.8")).toBe(false);
    expect(isPrivateAddress("2606:4700::1111")).toBe(false);
  });

  it("asks only http and https on their own ports, with no credentials and no private address", () => {
    expect(askable(new URL("https://exemplo.adv.br/"))).toBe(true);
    expect(askable(new URL("http://exemplo.adv.br/"))).toBe(true);
    expect(askable(new URL("ftp://exemplo.adv.br/"))).toBe(false);
    expect(askable(new URL("https://exemplo.adv.br:8443/"))).toBe(false);
    expect(askable(new URL("https://quem:senha@exemplo.adv.br/"))).toBe(false);
    expect(askable(new URL("http://169.254.169.254/latest/meta-data/"))).toBe(false);
    expect(askable(new URL("http://[::1]/"))).toBe(false);
  });

  it("keeps the words of a page, never its scripts, styles or marks", () => {
    const text = siteTextOf(
      `<html><head><style>p{color:red}</style><script>alert(1)</script></head><body><!-- nota -->` +
        `<h1>Exemplo Advocacia</h1><p>Família &amp; sucessões</p><p>Goi&#226;nia</p></body></html>`,
    );
    expect(text).toBe("Exemplo Advocacia\nFamília & sucessões\nGoiânia");
  });

  it("never reads a server of the machine's own network, even one that answers", async () => {
    const server = createServer((_req, res) => {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<p>segredo</p>");
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    try {
      expect(await readSiteText(`http://127.0.0.1:${port}/`)).toBeNull();
      expect(await readSiteText("http://localhost/")).toBeNull();
      expect(await readSiteText("não é endereço")).toBeNull();
    } finally {
      server.close();
    }
  });
});
