import { toNextJsHandler } from "better-auth/next-js";
import { assertAuthConfiguration, auth } from "@/lib/auth";
import { authFailureStage, safeAuthErrorCode } from "@/lib/auth-diagnostics";

export const runtime = "nodejs";

const handlers = toNextJsHandler(auth);
function configuredHandler(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    try {
      if (process.env.NODE_ENV === "production") assertAuthConfiguration();
      const response = await handler(request);
      const isEmailSignIn = request.method === "POST" && new URL(request.url).pathname.endsWith("/sign-in/email");
      if (isEmailSignIn) {
        if (response.ok) console.info("[auth] stage=sign_in_and_session_succeeded");
        else {
          let code: string | undefined;
          try { code = safeAuthErrorCode(await response.clone().json()); } catch { /* response body is not diagnostic data */ }
          console.warn(`[auth] stage=${authFailureStage(response.status, code)}`);
        }
      }
      return response;
    } catch {
      console.error("[auth] stage=configuration_or_handler_failure");
      return new Response("Authentication is temporarily unavailable.", { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  };
}
export const GET = configuredHandler(handlers.GET);
export const POST = configuredHandler(handlers.POST);
