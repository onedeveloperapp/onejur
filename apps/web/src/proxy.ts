// The interceptor (docs/PLANO.md 4.3; Next 16's proxy, formerly middleware). It checks the access token locally against
// the project's public keys and renews it only when it has expired, writing the renewed cookies on the response. Three
// results that never mix: valid; invalid, and the person goes to sign in; expired with a renewal that did not answer,
// and a page says the session could not be confirmed, with a way to try again, never sending the person back to sign
// in. No exemption depends on a header, a cookie or a parameter the client chooses.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * The logged area: the pages of (casca). The site and the pages of (link) pass, and so does the kit's page, which
 * answers only where KIT_PAGE=on and draws invented data.
 */
const LOGGED = /^\/(inicio|espera|casos|configuracoes)(\/|$)/u;

export async function proxy(request: NextRequest) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  const response = NextResponse.next({ request });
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
    const { data, error } = await supabase.auth.getClaims();
    signedIn = Boolean(data?.claims?.sub) && !error;
    unconfirmed = Boolean(error) && /fetch|network|timeout/iu.test(String(error?.message ?? ""));
  } catch {
    unconfirmed = true;
  }
  if (LOGGED.test(request.nextUrl.pathname) && !signedIn) {
    const target = unconfirmed ? "/sessao" : "/entrar";
    return NextResponse.redirect(new URL(target, request.url));
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|webp|ico|css|js|woff2)$).*)"],
};
