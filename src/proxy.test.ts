import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy, config } from "./proxy";

describe("production CSP and Proxy scope", () => {
  it("uses request nonce scripts without unsafe-inline or unsafe-eval in production", () => {
    const policy = buildContentSecurityPolicy("test-nonce", false);
    const scriptSource = policy.split("; ").find((directive) => directive.startsWith("script-src")) ?? "";
    expect(scriptSource).toContain("'nonce-test-nonce'");
    expect(scriptSource).toContain("'strict-dynamic'");
    expect(scriptSource).not.toContain("'unsafe-inline'");
    expect(scriptSource).not.toContain("'unsafe-eval'");
    expect(policy).toContain("frame-ancestors 'none'");
  });

  it("leaves APIs and framework assets outside the page nonce Proxy", () => {
    const matcher = config.matcher[0];
    expect(matcher.source).toContain("(?!api|_next/static|_next/image");
  });

  it("keeps form submissions same-origin while allowing top-level OAuth navigation", () => {
    const policy = buildContentSecurityPolicy("oauth-nonce", false);
    expect(policy).toContain("form-action 'self'");
    expect(policy).not.toContain("form-action https://www.strava.com");
  });
});
