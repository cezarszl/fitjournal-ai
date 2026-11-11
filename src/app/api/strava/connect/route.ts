import { NextRequest, NextResponse } from "next/server";
import { assertStravaRequestOrigin, getStravaConfig } from "@/features/strava/config";
import { issueOAuthState } from "@/features/strava/oauth-state";
import { prisma } from "@/lib/db/prisma";
import { getAuthenticatedOwnerSession } from "@/lib/auth-owner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const ownerSession = await getAuthenticatedOwnerSession().catch(() => null);
  if (!ownerSession) return new NextResponse("Unauthorized.", { status: 401, headers: { "Cache-Control": "no-store" } });
  try { assertStravaRequestOrigin(request.headers.get("host"), request.headers.get("origin")); }
  catch { return new NextResponse("A canonical same-origin request is required.", { status: 403, headers: { "Cache-Control": "no-store" } }); }
  let config;
  try {
    config = getStravaConfig();
  } catch {
    return new NextResponse("Strava is not configured for this environment.", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const state = await issueOAuthState(prisma, config.encryptionKey, { ownerId: ownerSession.owner.id, sessionId: ownerSession.sessionId });
    const url = new URL("https://www.strava.com/oauth/authorize");
    url.search = new URLSearchParams({ client_id: config.clientId, response_type: "code", redirect_uri: config.redirectUri, approval_prompt: "auto", scope: "activity:read", state }).toString();
    // Return the fixed provider URL as data. The authenticated client performs
    // a top-level navigation after this response sets the state cookie; a 303
    // from a form POST is subject to CSP form-action in Chrome.
    const response = NextResponse.json({ authorizationUrl: url.toString() }, { status: 200, headers: { "Cache-Control": "no-store" } });
    response.cookies.set("strava_oauth_state", state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/strava/callback", maxAge: 300 });
    return response;
  } catch {
    return new NextResponse("Could not start Strava authorization.", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
