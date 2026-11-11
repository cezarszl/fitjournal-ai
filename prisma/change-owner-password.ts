import "dotenv/config";

import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { ownerPasswordPolicy } from "../src/lib/password-core";
import { changeOwnerPassword, OwnerPasswordChangeError, verifyOwnerCurrentPassword } from "./change-owner-password-core";

export class PasswordChangeConfigurationError extends Error {}

export function validatePasswordChangeEnvironment(env: Record<string, string | undefined> = process.env): { databaseUrl: string } {
  if (env.OWNER_PASSWORD_CHANGE_ENABLED !== "true") {
    throw new PasswordChangeConfigurationError("Set OWNER_PASSWORD_CHANGE_ENABLED=true only for this explicit password change.");
  }
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new PasswordChangeConfigurationError("DATABASE_URL is required.");
  let parsed: URL;
  try { parsed = new URL(databaseUrl); }
  catch { throw new PasswordChangeConfigurationError("DATABASE_URL must be a PostgreSQL connection URL."); }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new PasswordChangeConfigurationError("DATABASE_URL must be a PostgreSQL connection URL.");
  }
  if (env.NODE_ENV === "production") {
    if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) {
      throw new PasswordChangeConfigurationError("A valid BETTER_AUTH_SECRET must be configured before changing the password.");
    }
    if (!env.BETTER_AUTH_URL?.startsWith("https://")) {
      throw new PasswordChangeConfigurationError("BETTER_AUTH_URL must be the canonical HTTPS origin before changing the password.");
    }
  }
  return { databaseUrl };
}

async function hiddenPassword(prompt: string): Promise<string> {
  if (!stdin.isTTY || !stdin.setRawMode) throw new Error("Password changes require an interactive TTY for hidden password entry.");
  stdout.write(prompt);
  stdin.setRawMode(true); stdin.resume(); stdin.setEncoding("utf8");
  return new Promise((resolve, reject) => {
    let value = "";
    const cleanup = () => { stdin.setRawMode(false); stdin.pause(); stdin.off("data", onData); stdout.write("\n"); };
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\u0003") { cleanup(); reject(new Error("Password change cancelled.")); return; }
        if (char === "\r" || char === "\n") { cleanup(); resolve(value); return; }
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
        else if (char >= " ") value += char;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const { databaseUrl } = validatePasswordChangeEnvironment();
  if (!stdin.isTTY || !stdout.isTTY) throw new Error("Password changes require an interactive terminal.");

  const rl = createInterface({ input: stdin, output: stdout });
  let confirmation: string;
  try { confirmation = await rl.question("Type CHANGE OWNER PASSWORD to continue: "); }
  finally { rl.close(); }
  if (confirmation !== "CHANGE OWNER PASSWORD") throw new Error("Password change cancelled.");

  // Keep this administrative CLI outside Next.js-only server modules.
  const [{ PrismaClient }, { PrismaPg }] = await Promise.all([
    import("../src/generated/prisma/client"),
    import("@prisma/adapter-pg"),
  ]);
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    const currentPassword = await hiddenPassword("Current owner password: ");
    await verifyOwnerCurrentPassword(prisma, currentPassword);

    const newPassword = await hiddenPassword("New password (12–128 characters): ");
    const confirmationPassword = await hiddenPassword("Confirm new password: ");
    if (newPassword !== confirmationPassword) throw new Error("New passwords did not match.");
    if (newPassword.length < ownerPasswordPolicy.minLength || newPassword.length > ownerPasswordPolicy.maxLength) {
      throw new Error("New password must be 12–128 characters.");
    }

    const result = await changeOwnerPassword(prisma, { currentPassword, newPassword });
    console.info(`Owner password changed successfully; ${result.sessionsRevoked} active session(s) revoked. Sign in again.`);
  } finally { await prisma.$disconnect(); }
}

function isDirectExecution(): boolean {
  const entrypoint = process.argv[1];
  return Boolean(entrypoint && path.resolve(entrypoint) === fileURLToPath(import.meta.url));
}

if (isDirectExecution()) {
  main().catch((error: unknown) => {
    if (error instanceof PasswordChangeConfigurationError || error instanceof OwnerPasswordChangeError || error instanceof Error && [
      "Password changes require an interactive TTY for hidden password entry.",
      "Password changes require an interactive terminal.", "Password change cancelled.", "New passwords did not match.",
      "New password must be 12–128 characters.", "Choose a new password different from the current password.",
    ].includes(error.message)) {
      console.error(error.message);
    } else {
      console.error("Owner password change failed. Check database connectivity and configuration; no credentials were logged.");
    }
    process.exitCode = 1;
  });
}
