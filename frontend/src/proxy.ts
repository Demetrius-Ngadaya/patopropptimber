import { NextResponse, type NextRequest } from "next/server";

/**
 * Runs before every page.
 *
 * 1. Route protection (both modes):
 *    - /admin/*   staff only
 *    - /account/* and /checkout  customers only
 *    The API enforces every permission again; this only avoids flashing private pages.
 *
 * 2. The PatoPro platform (PATOPRO_MODE=platform, patopro.shezoni.com):
 *    - /<business>/…  serves the normal page for that business; the API is told
 *      which business through the x-business header.
 *    - /, /pricing, /signup  are the platform's own pages.
 *    - a business page without a business (/admin…) goes back to the business used last.
 *    - /console/*  the PatoPro Console for SHEZONI staff, with its own sign-in (pp_console).
 *    On a business's own domain (single mode) none of this applies.
 */

const PLATFORM = process.env.PATOPRO_MODE === "platform";
const SLUG = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
const LAST_BUSINESS = "pp_last";

/** First path parts that are pages or files, never a business (and the words the API reserves). */
const NOT_A_BUSINESS = new Set([
  // pages and files of the website
  "admin", "api", "d", "q", "t", "login", "receipt", "forgot-password", "reset-password", "platform",
  "products", "cart", "checkout", "account", "faq", "register", "app", "icons", "images", "_next",
  // reserved by the API (config/patopro.php reserved_slugs)
  "apps", "auth", "logout", "signin", "signup", "jisajili", "ingia", "pricing", "bei", "vifurushi", "packages",
  "help", "msaada", "support", "docs", "blog", "about", "contact", "terms", "privacy", "static", "assets",
  "storage", "public", "img", "css", "js", "next", "shop", "duka", "patopro", "shezoni", "www", "mail", "email",
  "sms", "status", "health", "up", "dashboard", "billing", "pay", "lipa", "payments", "webhook", "webhooks",
  "join", "download", "install", "manifest", "robots", "sitemap", "favicon", "sw", "offline", "console", "engineer",
]);

/** Pages that belong to a business: on the platform they need one. */
const BUSINESS_PAGES = ["/admin", "/login", "/receipt", "/account", "/checkout", "/cart", "/products", "/faq", "/register", "/forgot-password", "/reset-password", "/app", "/d/", "/q/", "/t/"];

/** Staff and customer areas. `base` is "/<business>" on the platform, "" otherwise. */
function protect(req: NextRequest, path: string, base: string): NextResponse | null {
  const { search } = req.nextUrl;
  const hasToken = Boolean(req.cookies.get("mz_token")?.value);
  const type = req.cookies.get("mz_type")?.value;
  const to = (target: string) => new URL(base + target, req.url);

  const toLogin = () => {
    const url = to("/login");
    url.search = `?next=${encodeURIComponent(base + path + search)}`;
    return NextResponse.redirect(url);
  };

  if (path.startsWith("/admin") || path.startsWith("/receipt")) {
    if (!hasToken || type !== "staff") return toLogin();
  }
  if (path.startsWith("/account") || path.startsWith("/checkout")) {
    if (!hasToken) return toLogin();
    if (type === "staff") return NextResponse.redirect(to("/admin"));
  }
  if (path === "/login" && hasToken) {
    return NextResponse.redirect(to(type === "staff" ? "/admin" : "/account"));
  }
  return null;
}

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (!PLATFORM) return protect(req, pathname, "") ?? NextResponse.next();

  const first = pathname.split("/")[1] ?? "";

  // The PatoPro Console: its own sign-in, nothing to do with any business.
  if (first === "console") {
    const signedIn = Boolean(req.cookies.get("pp_console")?.value);
    if (pathname === "/console/login") {
      return signedIn ? NextResponse.redirect(new URL("/console", req.url)) : NextResponse.next();
    }
    if (!signedIn) {
      const url = new URL("/console/login", req.url);
      url.search = pathname === "/console" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  // patopro.shezoni.com/<business>/…
  if (SLUG.test(first) && !NOT_A_BUSINESS.has(first)) {
    const base = `/${first}`;
    const path = pathname.slice(base.length) || "/";
    const guard = protect(req, path, base);
    if (guard) return guard;

    const url = req.nextUrl.clone();
    url.pathname = path;
    const headers = new Headers(req.headers);
    headers.set("x-business", first);
    const res = NextResponse.rewrite(url, { request: { headers } });
    if (req.cookies.get(LAST_BUSINESS)?.value !== first) {
      res.cookies.set(LAST_BUSINESS, first, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
    }
    return res;
  }

  // The platform's own pages.
  const own: Record<string, string> = { "/": "/platform", "/pricing": "/platform/pricing", "/bei": "/platform/pricing", "/signup": "/platform/signup", "/jisajili": "/platform/signup" };
  if (own[pathname]) {
    const url = req.nextUrl.clone();
    url.pathname = own[pathname];
    return NextResponse.rewrite(url);
  }

  // A business page without its business: back to the one used last, or to the platform's home.
  if (BUSINESS_PAGES.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`))) {
    const last = req.cookies.get(LAST_BUSINESS)?.value;
    const url = req.nextUrl.clone();
    url.pathname = last && SLUG.test(last) && !NOT_A_BUSINESS.has(last) ? `/${last}${pathname}` : "/";
    url.search = last ? search : "";
    return NextResponse.redirect(url);
  }

  // Only this proxy says which business a request is for.
  if (req.headers.has("x-business")) {
    const headers = new Headers(req.headers);
    headers.delete("x-business");
    return NextResponse.next({ request: { headers } });
  }
  return NextResponse.next();
}

export const config = {
  // Every page and API call; not Next's own files, the icons or the app files at the root.
  matcher: ["/((?!_next/static|_next/image|icons/|images/|favicon\\.ico|icon\\.svg|sw\\.js|manifest\\.webmanifest|robots\\.txt).*)"],
};
