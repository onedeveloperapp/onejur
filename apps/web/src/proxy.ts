// The interceptor (docs/PLANO.md 4.3; Next 16's proxy, formerly middleware). It checks the access token locally against
// the project's public keys and renews it only when it has expired, writing the renewed cookies on the response. Three
// results that never mix: valid; invalid, and the person goes to sign in; expired with a renewal that did not answer,
// and a page says the session could not be confirmed, with a way to try again, never sending the person back to sign
// in. No exemption depends on a header, a cookie or a parameter the client chooses.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { LOGGED } from "./infra/logged.ts";

/**
 * An environment that is not the public one (the staging, behind the Vercel's own sign-in) says SITE_INDEX=off at run
 * time, so one build serves both: every answer then asks search engines to keep away, and robots.txt refuses all.
 */
function unindexed<T extends NextResponse>(response: T): T {
  if (process.env.SITE_INDEX === "off") response.headers.set("x-robots-tag", "noindex, nofollow");
  return response;
}

/** A renewal answers in two seconds or the session is said unconfirmed: the service's own retries may take thirty. */
const RENEWAL_MS = 2000;

async function withinTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("renewal_timeout")), RENEWAL_MS);
  });
  work.catch(() => {});
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

export async function proxy(request: NextRequest) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  // The path the gate of a layout sends back to after the challenge (a layout does not know its own path).
  const headers = new Headers(request.headers);
  headers.set("x-path", request.nextUrl.pathname + request.nextUrl.search);
  const response = NextResponse.next({ request: { headers } });
  if (!url || !key) {
    return unindexed(
      LOGGED.test(request.nextUrl.pathname) ? NextResponse.redirect(new URL("/entrar", request.url)) : response,
    );
  }
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  let signedIn = false;
  let unconfirmed: boolean;
  try {
    const { data, error } = await withinTime(supabase.auth.getClaims());
    signedIn = Boolean(data?.claims?.sub) && !error;
    // A service that fails (a 5xx, the network) leaves the session unconfirmed; only its refusal is a sign-out.
    unconfirmed = Boolean(error) && (error?.name === "AuthRetryableFetchError" || (error?.status ?? 0) >= 500);
  } catch {
    unconfirmed = true;
  }
  if (LOGGED.test(request.nextUrl.pathname) && !signedIn) {
    const target = new URL(unconfirmed ? "/sessao" : "/entrar", request.url);
    if (!unconfirmed) target.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return unindexed(NextResponse.redirect(target));
  }
  return unindexed(response);
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|webp|ico|css|js|woff2)$).*)"],
};
