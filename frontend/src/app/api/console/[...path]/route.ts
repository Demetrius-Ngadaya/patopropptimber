import { NextResponse, type NextRequest } from "next/server";
import { CONSOLE_COOKIE, apiUrl, clientIp, forbiddenCsrf, isTrustedWrite, setSession, unreachable } from "@/lib/server/backend";

/**
 * Same-origin gateway for the PatoPro Console: /api/console/businesses -> {API_URL}/platform/console/businesses
 * The Console token lives only in its own httpOnly cookie (never a business sign-in, never X-Business).
 * Signing in (login/verify, or login without the code step) stores it; logout and a 401 remove it.
 */
const secure = () => process.env.COOKIE_SECURE !== "false";

function setToken(res: NextResponse, token: string, expiresAt?: string) {
  res.cookies.set(CONSOLE_COOKIE, token, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", expires: expiresAt ? new Date(expiresAt) : undefined });
}

function clearToken(res: NextResponse) {
  res.cookies.set(CONSOLE_COOKIE, "", { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", maxAge: 0 });
}

async function handle(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  if (process.env.PATOPRO_MODE !== "platform") return NextResponse.json({ success: false, message: "Not found." }, { status: 404 });
  if (!isTrustedWrite(req)) return forbiddenCsrf();

  const { path } = await ctx.params;
  if (path.some((segment) => segment === ".." || segment.includes("\\"))) {
    return NextResponse.json({ success: false, message: "Invalid path." }, { status: 400 });
  }
  const joined = path.join("/");
  const hasBody = !["GET", "HEAD"].includes(req.method);

  const headers = new Headers({ Accept: "application/json", "X-Forwarded-For": clientIp(req), "User-Agent": req.headers.get("user-agent") ?? "PatoPro Console" });
  const type = req.headers.get("content-type");
  if (type) headers.set("Content-Type", type);
  const locale = req.cookies.get("mz_locale")?.value;
  if (locale === "en" || locale === "sw") headers.set("X-Locale", locale);
  const token = req.cookies.get(CONSOLE_COOKIE)?.value;
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let upstream: Response;
  try {
    upstream = await fetch(apiUrl(`platform/console/${path.map(encodeURIComponent).join("/")}`) + req.nextUrl.search, {
      method: req.method,
      headers,
      body: hasBody ? await req.text() : undefined,
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    return unreachable();
  }

  // Signing in: keep the token in the cookie and out of the page.
  if (req.method === "POST" && (joined === "login" || joined === "login/verify") && upstream.ok) {
    const body = await upstream.json().catch(() => null);
    const data = body?.data ?? {};
    if (data.token) {
      const { token: issued, ...rest } = data;
      const res = NextResponse.json({ ...body, data: rest });
      setToken(res, issued, data.expires_at);
      return res;
    }
    return NextResponse.json(body ?? { success: false }, { status: upstream.status });
  }

  // Opening a business from the Console: its sign-in goes into that business's own
  // cookie (path /<slug>), never to the page, and the page is sent there.
  if (req.method === "POST" && /^businesses\/\d+\/enter$/.test(joined) && upstream.ok) {
    const body = await upstream.json().catch(() => null);
    const data = body?.data ?? {};
    if (data.token && typeof data.slug === "string" && /^[a-z0-9][a-z0-9-]*$/.test(data.slug)) {
      const res = NextResponse.json({ success: true, message: body.message, data: { url: data.url, slug: data.slug, expires_at: data.expires_at } });
      setSession(res, data.token, "staff", data.expires_at, `/${data.slug}`);
      return res;
    }
    return NextResponse.json({ success: false, message: "Could not open the business." }, { status: 502 });
  }

  const out = new Headers();
  for (const name of ["content-type", "content-disposition", "retry-after", "cache-control"]) {
    const value = upstream.headers.get(name);
    if (value) out.set(name, value);
  }
  const res = new NextResponse(upstream.body, { status: upstream.status, headers: out });
  if (upstream.status === 401 || (joined === "logout" && req.method === "POST")) clearToken(res);
  return res;
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
