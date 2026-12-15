import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import type { TLSSocket } from "node:tls";
import { describe, it } from "node:test";

import { mniCertificateFetch } from "@onejur/courts/providers/mni-certificate";

import {
  CLIENT_PFX,
  CLIENT_PFX_PASSWORD,
  SERVER_CERTIFICATE_PEM,
  SERVER_PFX,
  SERVER_PFX_PASSWORD,
} from "./mni-certificate.fixture.ts";

const clientPfx = Uint8Array.from(Buffer.from(CLIENT_PFX, "base64"));

async function court(
  answer: (
    path: string,
    body: string,
    peer: string,
  ) => { status: number; body?: string; headers?: Record<string, string> },
): Promise<{ url: string; server: Server }> {
  const server = createServer(
    {
      pfx: Buffer.from(SERVER_PFX, "base64"),
      passphrase: SERVER_PFX_PASSWORD,
      requestCert: true,
      rejectUnauthorized: false,
    },
    (request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        const peer = (request.socket as TLSSocket).getPeerCertificate();
        const name = peer?.subject?.CN ?? "";
        const given = answer(request.url ?? "/", Buffer.concat(chunks).toString("utf8"), [name].flat().join(" "));
        response.writeHead(given.status, { "content-type": "text/xml", ...given.headers });
        response.end(given.body ?? "");
      });
    },
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { url: `https://127.0.0.1:${(server.address() as AddressInfo).port}/mni`, server };
}

describe("the firm's e-CNPJ as the MNI's client certificate", () => {
  it("shows the certificate to the court and carries the envelope as it was", async () => {
    let seen = { body: "", peer: "" };
    const { url, server } = await court((_path, body, peer) => {
      seen = { body, peer };
      return { status: 200, body: "<ok/>" };
    });
    try {
      const fetcher = mniCertificateFetch({
        pfx: clientPfx,
        passphrase: CLIENT_PFX_PASSWORD,
        ca: SERVER_CERTIFICATE_PEM,
      });
      const response = await fetcher(url, {
        method: "POST",
        headers: { "content-type": "text/xml; charset=utf-8", SOAPAction: '""' },
        body: "<envelope>á</envelope>",
      });
      assert.equal(response.status, 200);
      assert.equal(await response.text(), "<ok/>");
      assert.equal(seen.body, "<envelope>á</envelope>");
      assert.match(seen.peer, /EMPRESA DE ENSAIO LTDA/u);
    } finally {
      server.close();
    }
  });

  it("answers a redirect as it came, never following it", async () => {
    const { url, server } = await court(() => ({ status: 302, headers: { location: "https://example.invalid/" } }));
    try {
      const fetcher = mniCertificateFetch({
        pfx: clientPfx,
        passphrase: CLIENT_PFX_PASSWORD,
        ca: SERVER_CERTIFICATE_PEM,
      });
      const response = await fetcher(url, { method: "POST", body: "<x/>" });
      assert.equal(response.status, 302);
    } finally {
      server.close();
    }
  });

  it("refuses a court whose certificate it cannot check, with the error's code", async () => {
    const { url, server } = await court(() => ({ status: 200 }));
    try {
      const fetcher = mniCertificateFetch({ pfx: clientPfx, passphrase: CLIENT_PFX_PASSWORD });
      await assert.rejects(fetcher(url, { method: "POST", body: "<x/>" }), (error: Error & { code?: string }) => {
        assert.equal(typeof error.code, "string");
        return true;
      });
    } finally {
      server.close();
    }
  });

  it("keeps a refused connection's code and rejects an abort with its reason", async () => {
    const { url, server } = await court(() => ({ status: 200 }));
    server.close();
    await once(server, "close");
    const fetcher = mniCertificateFetch({
      pfx: clientPfx,
      passphrase: CLIENT_PFX_PASSWORD,
      ca: SERVER_CERTIFICATE_PEM,
    });
    await assert.rejects(fetcher(url, { method: "POST", body: "<x/>" }), { code: "ECONNREFUSED" });
    const aborted = AbortSignal.abort(new DOMException("tempo", "TimeoutError"));
    await assert.rejects(fetcher(url, { method: "POST", body: "<x/>", signal: aborted }), { name: "TimeoutError" });
    await assert.rejects(fetcher("http://127.0.0.1:1/mni", {}), { code: "ERR_INVALID_PROTOCOL" });
  });
});
