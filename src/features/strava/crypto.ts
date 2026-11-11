import "server-only";
import { createCipheriv, createDecipheriv, randomBytes, createHmac, timingSafeEqual } from "node:crypto";

export function encryptToken(token: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${ciphertext.toString("base64url")}`;
}

export function decryptToken(value: string, key: Buffer): string {
  const [version, iv, tag, ciphertext, extra] = value.split(".");
  if (version !== "v1" || !iv || !tag || !ciphertext || extra) throw new Error("Stored Strava token cannot be decrypted.");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
  } catch (cause) { throw new Error("Stored Strava token cannot be decrypted. Check the encryption key or reconnect Strava.", { cause }); }
}

export type OAuthStateBinding = { ownerId: string; sessionId: string };

function stateBinding(secret: Buffer, binding: OAuthStateBinding): string {
  return createHmac("sha256", secret).update(`fitjournal-strava-oauth-session-v1:${binding.ownerId}:${binding.sessionId}`).digest("base64url");
}

function equalText(left: string, right: string): boolean {
  const a = Buffer.from(left); const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createSignedState(secret: Buffer, binding: OAuthStateBinding, now = Date.now()): string {
  const payload = `${now}.${randomBytes(32).toString("base64url")}.${stateBinding(secret, binding)}`;
  const stateKey = createHmac("sha256", secret).update("fitjournal-strava-oauth-state-v1").digest();
  const mac = createHmac("sha256", stateKey).update(payload).digest("base64url");
  return `${payload}.${mac}`;
}

export function verifySignedState(value: string, secret: Buffer, binding: OAuthStateBinding, now = Date.now(), maxAgeMs = 5 * 60_000): boolean {
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  const [timestamp, nonce, sessionBinding, mac] = parts;
  if (!/^\d+$/.test(timestamp) || !/^[A-Za-z0-9_-]{40,50}$/.test(nonce) || !/^[A-Za-z0-9_-]{43}$/.test(sessionBinding) || !/^[A-Za-z0-9_-]{43}$/.test(mac)) return false;
  const issued = Number(timestamp);
  if (!Number.isSafeInteger(issued) || issued > now || now - issued > maxAgeMs) return false;
  if (!equalText(sessionBinding, stateBinding(secret, binding))) return false;
  const stateKey = createHmac("sha256", secret).update("fitjournal-strava-oauth-state-v1").digest();
  const expected = createHmac("sha256", stateKey).update(`${timestamp}.${nonce}.${sessionBinding}`).digest();
  const actual = Buffer.from(mac, "base64url");
  return actual.length === expected.length && timingSafeEqual(expected, actual);
}

export function consumeOAuthState(cookieValue: string | null, returnedValue: string | null, secret: Buffer, binding: OAuthStateBinding, now = Date.now()): boolean {
  return !!cookieValue && !!returnedValue && equalText(cookieValue, returnedValue) && verifySignedState(cookieValue, secret, binding, now);
}
