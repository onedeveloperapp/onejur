import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BLOCKED_CODE, guardLiteral, guardUrl, isBlockedIp, pinnedLookup, type ResolvedAddress } from "./ssrf.ts";

/** The guard that keeps the diagnosis from reading OneJur's own network: the ranges, the literals, the names, the connection. */

describe("isBlockedIp", () => {
  const blocked = [
    "0.0.0.0",
    "0.255.255.255",
    "10.0.0.1",
    "10.255.255.255",
    "100.64.0.0",
    "100.127.255.255",
    "127.0.0.1",
    "127.255.255.254",
    "169.254.169.254",
    "172.16.0.0",
    "172.31.255.255",
    "192.0.0.8",
    "192.168.1.1",
    "198.18.0.1",
    "198.19.255.255",
    "224.0.0.1",
    "239.255.255.250",
    "240.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "[::1]",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:10.0.0.1",
    "::127.0.0.1",
    "::ffff:0:192.168.0.1",
    "64:ff9b::a00:1",
    "64:ff9b::127.0.0.1",
    "64:ff9b:1::1",
    "2002:7f00:1::1",
    "2002:a9fe:a9fe::",
    "fc00::1",
    "fd12:3456:789a::1",
    "fe80::1",
    "fe80::1%eth0",
    "febf::1",
    "fec0::1",
    "ff02::1",
  ];
  const open = [
    "8.8.8.8",
    "1.1.1.1",
    "203.0.113.10",
    "100.63.255.255",
    "100.128.0.0",
    "172.15.255.255",
    "172.32.0.0",
    "169.253.255.255",
    "192.0.1.1",
    "192.169.0.1",
    "198.17.255.255",
    "198.20.0.0",
    "223.255.255.255",
    "2001:4860:4860::8888",
    "2606:4700:4700::1111",
    "::ffff:8.8.8.8",
    "64:ff9b::808:808",
    "2002:808:808::1",
    "fbff::1",
    "fe7f::1",
  ];

  for (const address of blocked) it(`refuses ${address}`, () => assert.equal(isBlockedIp(address), true));
  for (const address of open) it(`lets ${address} through`, () => assert.equal(isBlockedIp(address), false));

  it("refuses anything that is not an IP address", () => {
    for (const text of ["", "localhost", "escritorio-exemplo.test", "1.2.3", "1.2.3.256", "::g", "1::2::3"])
      assert.equal(isBlockedIp(text), true, text);
  });
});

describe("guardLiteral", () => {
  const code = (url: string) => guardLiteral(new URL(url))?.code ?? null;

  it("lets an ordinary http or https address through without asking anybody", () => {
    assert.equal(code("https://www.escritorio-exemplo.test/"), null);
    assert.equal(code("http://escritorio-exemplo.test:8080/contato"), null);
    assert.equal(code("http://203.0.113.10/"), null);
    assert.equal(code("http://[2001:4860:4860::8888]/"), null);
  });

  it("refuses an internal address however it is written", () => {
    for (const url of [
      "http://127.0.0.1/",
      "http://0x7f.0.0.1/",
      "http://0x7f.1/",
      "http://2130706433/",
      "http://017700000001/",
      "http://127.1/",
      "http://[::1]/",
      "http://[::ffff:127.0.0.1]/",
      "http://[fe80::1]/",
      "http://169.254.169.254/",
      "http://0/",
    ]) {
      assert.equal(code(url), "blocked_address", url);
    }
  });

  it("refuses localhost and its subdomains", () => {
    for (const url of ["http://localhost/", "http://LOCALHOST:3000/", "http://app.localhost/", "http://localhost./"])
      assert.equal(code(url), "blocked_address", url);
  });

  it("refuses another scheme and a user or password in the address", () => {
    for (const url of [
      "ftp://escritorio-exemplo.test/",
      "file:///etc/passwd",
      "gopher://escritorio-exemplo.test/",
      "data:text/html,oi",
      "javascript:alert(1)",
    ])
      assert.equal(code(url), "not_http", url);
    assert.equal(code("https://usuario@escritorio-exemplo.test/"), "invalid_url");
    assert.equal(code("https://usuario:senha@escritorio-exemplo.test/"), "invalid_url");
    assert.ok(!guardLiteral(new URL("https://usuario:senha@escritorio-exemplo.test/"))?.message.includes("senha@"));
  });
});

describe("guardUrl", () => {
  const resolving = (answers: Record<string, ResolvedAddress[] | Error>) => async (host: string) => {
    const answer = answers[host];
    if (answer instanceof Error) throw answer;
    return answer ?? [];
  };
  const PUBLIC = [{ address: "203.0.113.10", family: 4 }];

  it("lets a name through when every address it resolves to is public", async () => {
    assert.equal(
      await guardUrl(
        new URL("https://www.escritorio-exemplo.test/"),
        resolving({ "www.escritorio-exemplo.test": [...PUBLIC, { address: "2001:db8::10", family: 6 }] }),
      ),
      null,
    );
  });

  it("refuses a name when any address it resolves to is internal", async () => {
    const lookup = resolving({
      "interno.escritorio-exemplo.test": [{ address: "10.1.2.3", family: 4 }],
      "misto.escritorio-exemplo.test": [...PUBLIC, { address: "::ffff:192.168.0.10", family: 6 }],
      "metadados.escritorio-exemplo.test": [{ address: "169.254.169.254", family: 4 }],
    });
    for (const host of ["interno", "misto", "metadados"]) {
      const refused = await guardUrl(new URL(`https://${host}.escritorio-exemplo.test/`), lookup);
      assert.equal(refused?.code, "blocked_address", host);
      assert.ok(!refused?.message.includes("escritorio-exemplo"));
    }
  });

  it("says the name was not found when the lookup fails or answers nothing", async () => {
    const lookup = resolving({
      "falha.escritorio-exemplo.test": Object.assign(new Error("getaddrinfo ENOTFOUND falha.escritorio-exemplo.test"), {
        code: "ENOTFOUND",
      }),
    });
    for (const host of ["falha", "vazio"]) {
      const failed = await guardUrl(new URL(`https://${host}.escritorio-exemplo.test/`), lookup);
      assert.equal(failed?.code, "dns", host);
      assert.ok(!failed?.message.includes("escritorio-exemplo"));
    }
  });

  it("checks the literal first, and never asks the DNS for an IP or for localhost", async () => {
    let asked = 0;
    const lookup = async () => {
      asked += 1;
      return PUBLIC;
    };
    assert.equal((await guardUrl(new URL("http://127.0.0.1/"), lookup))?.code, "blocked_address");
    assert.equal((await guardUrl(new URL("http://localhost/"), lookup))?.code, "blocked_address");
    assert.equal(await guardUrl(new URL("http://203.0.113.10/"), lookup), null);
    assert.equal(asked, 0);
  });
});

describe("pinnedLookup", () => {
  type Answer = { error: NodeJS.ErrnoException | null; address?: string | ResolvedAddress[]; family?: number };
  const ask = (lookup: ReturnType<typeof pinnedLookup>, host: string, options: unknown) =>
    new Promise<Answer>((resolve) =>
      lookup(host, options, (error, address, family) => resolve({ error, address, family })),
    );

  it("answers one address, or all of them when node asks for all", async () => {
    const lookup = pinnedLookup(async () => [
      { address: "203.0.113.10", family: 4 },
      { address: "2001:db8::10", family: 6 },
    ]);
    assert.deepEqual(await ask(lookup, "www.escritorio-exemplo.test", {}), {
      error: null,
      address: "203.0.113.10",
      family: 4,
    });
    const all = await ask(lookup, "www.escritorio-exemplo.test", { all: true });
    assert.equal(all.error, null);
    assert.deepEqual(all.address, [
      { address: "203.0.113.10", family: 4 },
      { address: "2001:db8::10", family: 6 },
    ]);
    assert.deepEqual(await ask(lookup, "www.escritorio-exemplo.test", { family: 6 }), {
      error: null,
      address: "2001:db8::10",
      family: 6,
    });
  });

  it("refuses at the connection a name that now answers an internal address, and an internal IP", async () => {
    const lookup = pinnedLookup(async () => [
      { address: "203.0.113.10", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ]);
    for (const options of [{}, { all: true }]) {
      const refused = await ask(lookup, "muda.escritorio-exemplo.test", options);
      assert.equal(refused.error?.code, BLOCKED_CODE);
    }
    assert.equal(
      (
        await ask(
          pinnedLookup(async () => []),
          "10.0.0.1",
          {},
        )
      ).error?.code,
      BLOCKED_CODE,
    );
    assert.deepEqual(
      await ask(
        pinnedLookup(async () => []),
        "203.0.113.10",
        {},
      ),
      { error: null, address: "203.0.113.10", family: 4 },
    );
  });

  it("passes a failed lookup on as an error", async () => {
    const lookup = pinnedLookup(async () => {
      throw Object.assign(new Error("not found"), { code: "ENOTFOUND" });
    });
    assert.equal((await ask(lookup, "nao-existe.escritorio-exemplo.test", {})).error?.code, "ENOTFOUND");
  });
});
