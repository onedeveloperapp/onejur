import { request } from "node:https";
import { rootCertificates } from "node:tls";

/**
 * The `fetch` the MNI client uses when the court authenticates the firm by its own e-CNPJ A1 as the TLS client
 * certificate (the owner, 2026-12-15, D53): Node's https with the PFX and its password, so no other library carries
 * the certificate. Only what `MniFilingChannel` asks of a fetch: one request with its method, headers, body and
 * signal; a redirect is never followed (its status is answered as it came); an error keeps its `code` (a name that
 * does not resolve, a connection refused, the court's certificate failing its check), which the client reads to tell
 * what never reached the court from what may have; an abort rejects with the signal's reason. The court's own
 * certificate is checked as any https request checks it, against Node's roots plus `ca` when given (a court whose
 * certificate comes from a root Node does not carry, such as ICP-Brasil's).
 */
export function mniCertificateFetch(certificate: {
  pfx: Uint8Array;
  passphrase: string;
  ca?: string | readonly string[];
}): typeof fetch {
  const ca = certificate.ca === undefined ? undefined : [...rootCertificates, ...[certificate.ca].flat()];
  const certified = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.protocol !== "https:")
      throw Object.assign(new TypeError("mni: https only"), { code: "ERR_INVALID_PROTOCOL" });
    const signal = init.signal ?? null;
    if (signal?.aborted) throw signal.reason;
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((value, key) => {
      headers[key] = value;
    });
    const body =
      init.body === undefined || init.body === null
        ? null
        : typeof init.body === "string"
          ? Buffer.from(init.body, "utf8")
          : Buffer.from(init.body as Uint8Array);
    if (body) headers["content-length"] = String(body.length);
    return await new Promise<Response>((resolve, reject) => {
      const outgoing = request(
        url,
        {
          method: init.method ?? "GET",
          headers,
          pfx: Buffer.from(certificate.pfx),
          passphrase: certificate.passphrase,
          ...(ca ? { ca } : {}),
        },
        (incoming) => {
          const chunks: Buffer[] = [];
          incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
          incoming.on("error", reject);
          incoming.on("end", () => {
            const answer = new Headers();
            for (const [key, value] of Object.entries(incoming.headers)) {
              if (Array.isArray(value)) for (const each of value) answer.append(key, each);
              else if (value !== undefined) answer.set(key, value);
            }
            const status = incoming.statusCode ?? 0;
            resolve(
              new Response(status === 204 || status === 304 ? null : Buffer.concat(chunks), {
                status: status >= 200 && status <= 599 ? status : 599,
                headers: answer,
              }),
            );
          });
        },
      );
      const abort = () => outgoing.destroy(signal?.reason instanceof Error ? signal.reason : new Error("aborted"));
      signal?.addEventListener("abort", abort, { once: true });
      outgoing.on("error", (error) => {
        signal?.removeEventListener("abort", abort);
        reject(signal?.aborted ? signal.reason : error);
      });
      outgoing.on("close", () => signal?.removeEventListener("abort", abort));
      outgoing.end(body ?? undefined);
    });
  };
  return certified as typeof fetch;
}
