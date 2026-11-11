import { describe, expect, it } from "vitest";
import { hashOwnerPassword, ownerPasswordPolicy, verifyOwnerPassword } from "./password-core";

describe("owner password hashing", () => {
  it("uses Argon2id and verifies only the correct password", async () => {
    const password = "correct horse battery staple";
    const digest = await hashOwnerPassword(password);
    expect(digest).not.toContain(password);
    expect(digest.startsWith("$argon2id$")).toBe(true);
    await expect(verifyOwnerPassword(digest, password)).resolves.toBe(true);
    await expect(verifyOwnerPassword(digest, "incorrect password")).resolves.toBe(false);
    expect(ownerPasswordPolicy.minLength).toBe(12);
  });
});
