import { NextRequest, NextResponse } from "next/server";
import { consumeOAuthState } from "@/features/strava/crypto";
import { assertLocalRequestHost, getStravaConfig } from "@/features/strava/config";
import { exchangeAuthorizationCode } from "@/features/strava/http";
import { strava } from "@/features/strava/server";
import { getAuthenticatedOwner } from "@/lib/auth-owner";

export const dynamic = "force-dynamic";
const localPage = "http://localhost:3000/integrations/strava";

export async function GET(request: NextRequest) {
  const cookieState = request.cookies.get("strava_oauth_state")?.value;
  const response = (result: string) => {
    const redirect = NextResponse.redirect(new URL(`/integrations/strava?connection=${encodeURIComponent(result)}`, localPage));
    redirect.cookies.delete("strava_oauth_state");
    redirect.headers.set("Cache-Control", "no-store");
    return redirect;
  };
  try {
    if (!await getAuthenticatedOwner()) return response("unauthorized");
    assertLocalRequestHost(request.headers.get("host"));
    const config = getStravaConfig();
    const params = request.nextUrl.searchParams;
    if (params.get("error")) return response("consent-denied");
    const state = params.get("state"); const code = params.get("code");
    if (!consumeOAuthState(cookieState ?? null, state, config.encryptionKey)) return response("invalid-state");
    if (!code) return response("missing-code");
    const token = await exchangeAuthorizationCode(code, config.clientId, config.clientSecret);
    if (!token.scope.split(/[ ,]+/).includes("activity:read") && !token.scope.split(/[ ,]+/).includes("activity:read_all")) return response("missing-scope");
    await strava.saveAuthorization(token);
    return response("connected");
  } catch {
    return response(cookieState ? "connection-failed" : "invalid-state");
  }
}
