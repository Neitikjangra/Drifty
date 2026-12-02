import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * Refreshes the Supabase session cookie and sends signed-out visitors of /app to
 * /login. This is only an optimistic gate: every page and route re-checks access
 * on the server.
 */
export async function proxy(request: NextRequest) {
  // Supabase falls back to the Site URL (e.g. "/?code=…") when the callback isn't in its
  // allowed redirect list. Send those sign-in links to our callback instead of losing them.
  const { pathname, searchParams } = request.nextUrl;
  if (pathname === "/" && (searchParams.has("code") || searchParams.has("token_hash"))) {
    const callback = request.nextUrl.clone();
    callback.pathname = "/auth/callback";
    return NextResponse.redirect(callback);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getClaims verifies the session token locally (signing keys are cached) and refreshes it when
  // it has expired, instead of a network round trip to the auth server on every page and click.
  // This is only the optimistic gate; every page and route still verifies the user itself.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  // The installed app starts at "/?source=pwa": agency users go to their projects, clients to
  // their room (via /app), and everyone else sees the home page instead of the sign-in screen.
  if (pathname === "/" && searchParams.get("source") === "pwa" && (signedIn || request.cookies.has("drifty_guest"))) {
    const home = request.nextUrl.clone();
    home.pathname = "/app";
    home.search = "";
    return NextResponse.redirect(home);
  }
  // A client opening the installed app (start_url /app) is let through to /app only, which
  // verifies their guest cookie and sends them to their room.
  const guestHome = request.nextUrl.pathname === "/app" && request.cookies.has("drifty_guest");
  if (!signedIn && !guestHome && request.nextUrl.pathname.startsWith("/app")) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}`;
    return NextResponse.redirect(login);
  }
  return response;
}

// Every page (not API routes, which save refreshed cookies themselves, or static files):
// a page that reads the session without this could rotate the sign-in token and drop the
// new one, signing the person out on their next page.
export const config = {
  matcher: ["/((?!api/|_next/|brand/|demo/|sw\.js|favicon\.ico|.*\.(?:png|jpg|jpeg|webp|gif|svg|ico|txt|xml|webmanifest)$).*)"],
};
