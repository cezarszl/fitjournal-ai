import { hash, verify } from "@node-rs/argon2";

export const ownerPasswordPolicy = {
  minLength: 12,
  maxLength: 128,
  // @node-rs/argon2 Algorithm.Argon2id enum value. Numeric use is required by isolatedModules.
  argon2id: { algorithm: 2, memoryCost: 65_536, timeCost: 3, parallelism: 1, outputLen: 32 },
} as const;

export function hashOwnerPassword(password: string): Promise<string> {
  return hash(password, ownerPasswordPolicy.argon2id);
}

export function verifyOwnerPassword(passwordHash: string, password: string): Promise<boolean> {
  return verify(passwordHash, password);
}
