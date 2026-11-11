import { NextRequest, NextResponse } from "next/server";
import { consumeOAuthStateOnce } from "@/features/strava/oauth-state";
import { assertStravaCallbackHost, getStravaConfig, getStravaIntegrationUrl } from "@/features/strava/config";
import { exchangeAuthorizationCode } from "@/features/strava/http";
import { strava } from "@/features/strava/server";
import { getAuthenticatedOwnerSession } from "@/lib/auth-owner";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const cookieState = request.cookies.get("strava_oauth_state")?.value;
  const response = (result: string) => {
    const redirect = NextResponse.redirect(new URL(`/integrations/strava?connection=${encodeURIComponent(result)}`, getStravaIntegrationUrl()));
    // Match the path used when setting the cookie; deletion with Path=/ would
    // leave the callback-scoped cookie alive in some browsers.
    redirect.cookies.set("strava_oauth_state", "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/strava/callback",
      maxAge: 0,
    });
    redirect.headers.set("Cache-Control", "no-store");
    return redirect;
  };
  try {
    const ownerSession = await getAuthenticatedOwnerSession();
    if (!ownerSession) return response("unauthorized");
    assertStravaCallbackHost(request.headers.get("host"));
    const config = getStravaConfig();
    const params = request.nextUrl.searchParams;
    if (!await consumeOAuthStateOnce(prisma, cookieState ?? null, params.get("state"), config.encryptionKey, { ownerId: ownerSession.owner.id, sessionId: ownerSession.sessionId })) return response("invalid-state");
    if (params.get("error")) return response("consent-denied");
    const code = params.get("code");
    if (!code) return response("missing-code");
    const token = await exchangeAuthorizationCode(code, config.clientId, config.clientSecret);
    if (!token.scope.split(/[ ,]+/).includes("activity:read") && !token.scope.split(/[ ,]+/).includes("activity:read_all")) return response("missing-scope");
    await strava.saveAuthorization(token);
    return response("connected");
  } catch {
    return response(cookieState ? "connection-failed" : "invalid-state");
  }
}
