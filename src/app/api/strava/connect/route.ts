import { NextRequest, NextResponse } from "next/server";
import { createSignedState } from "@/features/strava/crypto";
import { assertLocalRequestHost, getStravaConfig } from "@/features/strava/config";
import { getAuthenticatedOwner } from "@/lib/auth-owner";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    if (!await getAuthenticatedOwner()) return new NextResponse("Unauthorized.", { status: 401 });
    assertLocalRequestHost(request.headers.get("host"));
    const config = getStravaConfig();
    if (request.headers.get("origin") !== "http://localhost:3000") return new NextResponse("Local same-origin request required.", { status: 403 });
    const state = createSignedState(config.encryptionKey);
    const url = new URL("https://www.strava.com/oauth/authorize");
    url.search = new URLSearchParams({ client_id: config.clientId, response_type: "code", redirect_uri: config.redirectUri, approval_prompt: "auto", scope: "activity:read", state }).toString();
    const response = NextResponse.redirect(url, 303);
    response.cookies.set("strava_oauth_state", state, { httpOnly: true, sameSite: "lax", secure: true, path: "/api/strava/callback", maxAge: 300 });
    return response;
  } catch {
    return new NextResponse("Strava connection is available only on localhost with valid server configuration.", { status: 400 });
  }
}
