import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = ["demo-state.tsx", "demo-app.tsx", "demo-data.ts"].map((name) => readFileSync(new URL(name, import.meta.url), "utf8")).join("\n");

describe("demo security boundary", () => {
  it("does not import owner persistence, owner actions, or external provider clients", () => {
    expect(source).not.toMatch(/from ["'][^"']*(?:prisma|journal\/server|foods\/server|goals\/server|features\/[^"']*\/actions|auth-owner|openai|strava\/server|sync-queue)[^"']*["']/i);
    expect(source).not.toMatch(/process\.env|DATABASE_URL|userId|ownerId/);
  });
});
