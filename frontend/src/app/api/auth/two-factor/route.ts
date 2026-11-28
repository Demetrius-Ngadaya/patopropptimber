import { NextResponse, type NextRequest } from "next/server";
import { apiUrl, forbiddenCsrf, forwardHeaders, isTrustedWrite, sessionPath, setSession, unreachable } from "@/lib/server/backend";

/** Second login step: exchanges the challenge + authenticator code for a session cookie. */
export async function POST(req: NextRequest) {
  if (!isTrustedWrite(req)) return forbiddenCsrf();

  let upstream: Response;
  try {
    upstream = await fetch(apiUrl("auth/two-factor/verify"), {
      method: "POST",
      headers: forwardHeaders(req, { "Content-Type": "application/json" }),
      body: await req.text(),
      cache: "no-store",
    });
  } catch {
    return unreachable();
  }

  const body = await upstream.json().catch(() => ({ success: false, message: "Unexpected response from the server." }));
  if (!upstream.ok || !body?.data?.token) {
    return NextResponse.json(body, { status: upstream.status || 500 });
  }

  const { token, expires_at, user } = body.data;
  const res = NextResponse.json({ success: true, message: body.message, data: { user } });
  setSession(res, token, user.type, expires_at, sessionPath(req));
  return res;
}
