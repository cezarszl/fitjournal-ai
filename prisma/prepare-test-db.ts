import "dotenv/config";

import { spawnSync } from "node:child_process";
import { Client } from "pg";
import { requireTestDatabaseUrl } from "./test-db-guard";

const testUrl = requireTestDatabaseUrl();
const developmentUrl = process.env.DATABASE_URL;
if (!developmentUrl) throw new Error("DATABASE_URL is required");
const adminUrl = new URL(developmentUrl);
const admin = new Client({ connectionString: adminUrl.toString() });

try {
  await admin.connect();
  const found = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", ["fitjournal_test"]);
  if (found.rowCount === 0) {
    await admin.query('CREATE DATABASE "fitjournal_test"');
    console.log("Created isolated fitjournal_test database.");
  }
} finally {
  await admin.end();
}

const migration = spawnSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
  env: { ...process.env, DATABASE_URL: testUrl },
  stdio: "inherit",
});
if (migration.error) throw migration.error;
if (migration.status !== 0) process.exit(migration.status ?? 1);
