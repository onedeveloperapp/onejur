// The interceptor (docs/PLANO.md 4.3; Next 16's proxy, formerly middleware). It checks the access token locally against
// the project's public keys and renews it only when it has expired, writing the renewed cookies on the response. Three
// results that never mix: valid; invalid, and the person goes to sign in; expired with a renewal that did not answer,
// and a page says the session could not be confirmed, with a way to try again, never sending the person back to sign
// in. No exemption depends on a header, a cookie or a parameter the client chooses.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * The pages that need a session: the logged area (casca), the operator's console, and the steps of the door a person
 * takes signed in (the start, the second factor, its challenge). The site and the other pages of (link) pass, and so
 * does the kit's page, which answers only where KIT_PAGE=on and draws invented data.
 */
const LOGGED =
  /^\/(inicio|espera|casos|equipe|configurar|settings|assinatura|admin|comecar|aceite|fator|entrar\/fator)(\/|$)/u;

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
    return LOGGED.test(request.nextUrl.pathname) ? NextResponse.redirect(new URL("/entrar", request.url)) : response;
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
    return NextResponse.redirect(target);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|webp|ico|css|js|woff2)$).*)"],
};
