// Who is signed in (docs/PLANO.md 4.3): the access token's signature checked locally against the project's public
// keys (ES256, measure 1) by @supabase/ssr's getClaims, which fetches the keys once and only asks the sign-in server
// when the token has expired. The browser's configuration (the address and the publishable key) is written by the
// server at run time, never in NEXT_PUBLIC_, so one build serves every environment.
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Claims } from "./db.ts";

export interface BrowserConfig {
  url: string;
  publishableKey: string;
}

export function browserConfig(): BrowserConfig | null {
  const url = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  return url && publishableKey ? { url, publishableKey } : null;
}

/** The server's client of the sign-in service, over the request's cookies. */
export async function authClient() {
  const config = browserConfig();
  if (!config) return null;
  const store = await cookies();
  return createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // A server component cannot write cookies; the proxy and the actions can, and do.
        }
      },
    },
  });
}

/** The verified claims of the request, or null when nobody is signed in or the token does not verify. */
export async function currentClaims(): Promise<Claims | null> {
  const client = await authClient();
  if (!client) return null;
  const { data, error } = await client.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const c = data.claims as Record<string, unknown>;
  return {
    sub: String(c.sub),
    role: String(c.role ?? "authenticated"),
    aal: c.aal === "aal2" ? "aal2" : "aal1",
    session_id: String(c.session_id ?? ""),
    // The address the token was issued for, so a page can tell whether the signed in account is the one a link
    // names. The database never trusts it: private.my_email() reads the confirmed address from the account.
    ...(typeof c.email === "string" && c.email ? { email: c.email.toLowerCase() } : {}),
  };
}

/**
 * The address of this app as the request reached it, for the links the sign-in service puts in its e-mails (the
 * return of a confirmation or of a new password). Behind Vercel's edge, its forwarded host and protocol.
 */
export async function requestOrigin(): Promise<string> {
  const { headers } = await import("next/headers");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1)(:|$)/u.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}
