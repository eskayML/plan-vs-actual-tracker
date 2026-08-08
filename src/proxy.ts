import { NextRequest, NextResponse } from "next/server";

/**
 * Optimistic auth redirects. Full enforcement happens in API routes
 * (requireUser) — this only prevents flashing protected pages to
 * unauthenticated visitors.
 */
const SESSION_COOKIE = "pvat_session";
const protectedRoutes = ["/", "/plans", "/actuals", "/report"];
const authRoutes = ["/login", "/signup"];

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  if (protectedRoutes.includes(pathname) && !hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (authRoutes.includes(pathname) && hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/plans", "/actuals", "/report", "/login", "/signup"],
};
