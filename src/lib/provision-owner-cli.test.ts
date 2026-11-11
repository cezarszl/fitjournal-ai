import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { ProvisioningConfigurationError, validateProvisioningEnvironment } from "../../prisma/provision-owner";

describe("owner provisioning CLI startup", () => {
  it("validates configuration without connecting to the database or writing records", () => {
    expect(() => validateProvisioningEnvironment({})).toThrow(ProvisioningConfigurationError);
    expect(validateProvisioningEnvironment({
      OWNER_PROVISIONING_ENABLED: "true",
      DATABASE_URL: "postgresql://user:pass@localhost:5432/fitjournal",
      NODE_ENV: "development",
    })).toEqual({ databaseUrl: "postgresql://user:pass@localhost:5432/fitjournal" });
  });

  it("loads the CLI's actual tsx import graph and validates config before database access", () => {
    const script = [
      "import('./prisma/provision-owner.ts').then(({ validateProvisioningEnvironment, ProvisioningConfigurationError }) => {",
      "try { validateProvisioningEnvironment({}); process.exitCode = 1; }",
      "catch (error) { if (error instanceof ProvisioningConfigurationError) console.log('CLI_IMPORT_AND_CONFIG_VALIDATION_OK'); else process.exitCode = 2; }",
      "})",
    ].join(" ");
    const output = execFileSync("pnpm", ["exec", "node", "--import", "tsx/esm", "--input-type=module", "--eval", script], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: { ...process.env, OWNER_PROVISIONING_ENABLED: "false" },
      timeout: 20_000,
    });
    expect(output.trim()).toBe("CLI_IMPORT_AND_CONFIG_VALIDATION_OK");
  });

  it("rejects production configuration without a strong auth secret before provisioning", () => {
    expect(() => validateProvisioningEnvironment({
      OWNER_PROVISIONING_ENABLED: "true",
      DATABASE_URL: "postgresql://user:pass@localhost:5432/fitjournal",
      NODE_ENV: "production",
      BETTER_AUTH_URL: "https://fitjournal.example",
    })).toThrow("A valid BETTER_AUTH_SECRET must be configured before provisioning.");
  });
});
