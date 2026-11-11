import "dotenv/config";

import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { hashOwnerPassword, ownerPasswordPolicy } from "../src/lib/password-core";

export type ProvisioningEnvironment = {
  databaseUrl: string;
};

export class ProvisioningConfigurationError extends Error {}

/** Validate non-secret configuration before opening a TTY or connecting to the database. */
export function validateProvisioningEnvironment(
  env: Record<string, string | undefined> = process.env,
): ProvisioningEnvironment {
  if (env.OWNER_PROVISIONING_ENABLED !== "true") {
    throw new ProvisioningConfigurationError("Set OWNER_PROVISIONING_ENABLED=true only for this explicit one-time command.");
  }
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new ProvisioningConfigurationError("DATABASE_URL is required.");
  let parsed: URL;
  try { parsed = new URL(databaseUrl); }
  catch { throw new ProvisioningConfigurationError("DATABASE_URL must be a PostgreSQL connection URL."); }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new ProvisioningConfigurationError("DATABASE_URL must be a PostgreSQL connection URL.");
  }
  if (env.NODE_ENV === "production") {
    if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) {
      throw new ProvisioningConfigurationError("A valid BETTER_AUTH_SECRET must be configured before provisioning.");
    }
    if (!env.BETTER_AUTH_URL?.startsWith("https://")) {
      throw new ProvisioningConfigurationError("BETTER_AUTH_URL must be the canonical HTTPS origin before provisioning.");
    }
  }
  return { databaseUrl };
}

async function hiddenPassword(prompt: string): Promise<string> {
  if (!stdin.isTTY || !stdin.setRawMode) throw new Error("Owner provisioning requires an interactive TTY for hidden password entry.");
  stdout.write(prompt);
  stdin.setRawMode(true); stdin.resume(); stdin.setEncoding("utf8");
  return new Promise((resolve, reject) => {
    let value = "";
    const cleanup = () => { stdin.setRawMode(false); stdin.pause(); stdin.off("data", onData); stdout.write("\n"); };
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\u0003") { cleanup(); reject(new Error("Provisioning cancelled.")); return; }
        if (char === "\r" || char === "\n") { cleanup(); resolve(value); return; }
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
        else if (char >= " ") value += char;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const { databaseUrl } = validateProvisioningEnvironment();
  if (!stdin.isTTY || !stdout.isTTY) throw new Error("Owner provisioning requires an interactive terminal.");

  const rl = createInterface({ input: stdin, output: stdout });
  let email: string;
  let confirmation: string;
  try {
    email = (await rl.question("Owner email: ")).trim().toLowerCase();
    confirmation = await rl.question("Type PROVISION OWNER to continue: ");
  } finally { rl.close(); }
  if (confirmation !== "PROVISION OWNER") throw new Error("Provisioning cancelled.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error("Enter a valid email address.");
  const password = await hiddenPassword("Owner password (12–128 characters): ");
  const confirmationPassword = await hiddenPassword("Confirm password: ");
  if (password !== confirmationPassword) throw new Error("Passwords did not match.");
  if (password.length < ownerPasswordPolicy.minLength || password.length > ownerPasswordPolicy.maxLength) throw new Error("Password must be 12–128 characters.");

  // Import the plain Node Prisma dependencies only after validation and secure input.
  // The Next.js-only db/prisma and password modules carry `server-only` markers.
  const [{ PrismaClient, Prisma }, { PrismaPg }] = await Promise.all([
    import("../src/generated/prisma/client"),
    import("@prisma/adapter-pg"),
  ]);
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    const existingOwner = await prisma.authUser.findUnique({ where: { singletonKey: "owner" }, select: { email: true } });
    if (existingOwner) {
      if (existingOwner.email.toLowerCase() === email) { console.info("The owner account is already provisioned; no changes were made."); return; }
      throw new Error("An owner already exists. A second owner cannot be provisioned.");
    }
    const passwordHash = await hashOwnerPassword(password);
    await prisma.$transaction(async (tx) => {
      const count = await tx.authUser.count();
      if (count !== 0) throw new Error("An owner already exists. No changes were made.");
      const users = await tx.user.findMany({ select: { id: true }, take: 2 });
      if (users.length > 1) throw new Error("Provisioning requires zero or exactly one existing domain user.");
      const domainUser = users[0] ?? await tx.user.create({ data: {}, select: { id: true } });
      const id = randomUUID();
      await tx.authUser.create({ data: { id, name: email, email, emailVerified: false, domainUserId: domainUser.id, singletonKey: "owner" } });
      await tx.authAccount.create({ data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: passwordHash } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    console.info("The owner account was provisioned successfully. No password or journal data was printed.");
  } finally { await prisma.$disconnect(); }
}

function isDirectExecution(): boolean {
  const entrypoint = process.argv[1];
  return Boolean(entrypoint && path.resolve(entrypoint) === fileURLToPath(import.meta.url));
}

if (isDirectExecution()) {
  main().catch((error: unknown) => {
    if (error instanceof ProvisioningConfigurationError || error instanceof Error && [
      "Owner provisioning requires an interactive TTY for hidden password entry.",
      "Owner provisioning requires an interactive terminal.",
      "Provisioning cancelled.", "Passwords did not match.", "Enter a valid email address.", "Password must be 12–128 characters.",
      "An owner already exists. A second owner cannot be provisioned.", "An owner already exists. No changes were made.",
      "Provisioning requires zero or exactly one existing domain user.",
    ].includes(error.message)) {
      console.error(error.message);
    } else {
      console.error("Owner provisioning failed. Check database connectivity and configuration; no credentials were logged.");
    }
    process.exitCode = 1;
  });
}
