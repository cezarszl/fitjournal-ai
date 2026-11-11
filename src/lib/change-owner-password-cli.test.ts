import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { PasswordChangeConfigurationError, validatePasswordChangeEnvironment } from "../../prisma/change-owner-password";

describe("owner password-change CLI", () => {
  it("requires its explicit flag and accepts only PostgreSQL connection URLs", () => {
    expect(() => validatePasswordChangeEnvironment({})).toThrow(PasswordChangeConfigurationError);
    expect(() => validatePasswordChangeEnvironment({ OWNER_PASSWORD_CHANGE_ENABLED: "true", DATABASE_URL: "https://example.test" }))
      .toThrow("DATABASE_URL must be a PostgreSQL connection URL.");
    expect(validatePasswordChangeEnvironment({
      OWNER_PASSWORD_CHANGE_ENABLED: "true", DATABASE_URL: "postgresql://test:test@localhost:5432/fitjournal_test", NODE_ENV: "test",
    })).toEqual({ databaseUrl: "postgresql://test:test@localhost:5432/fitjournal_test" });
  });

  it("imports through the Node/tsx loader and validates before touching the database", () => {
    const script = [
      "import('./prisma/change-owner-password.ts').then(({ validatePasswordChangeEnvironment, PasswordChangeConfigurationError }) => {",
      "try { validatePasswordChangeEnvironment({}); process.exitCode = 1; }",
      "catch (error) { if (error instanceof PasswordChangeConfigurationError) console.log('PASSWORD_CHANGE_CLI_IMPORT_OK'); else process.exitCode = 2; }",
      "})",
    ].join(" ");
    const output = execFileSync("pnpm", ["exec", "node", "--import", "tsx/esm", "--input-type=module", "--eval", script], {
      cwd: process.cwd(), encoding: "utf8", env: { ...process.env, OWNER_PASSWORD_CHANGE_ENABLED: "false" }, timeout: 20_000,
    });
    expect(output.trim()).toBe("PASSWORD_CHANGE_CLI_IMPORT_OK");
  });
});
