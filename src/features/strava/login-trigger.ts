/** Better Auth path/context predicate kept pure for regression tests. */
export function isSuccessfulEmailLogin(path: string, newSession: unknown): boolean {
  return path === "/sign-in/email" && newSession !== null && newSession !== undefined;
}
