# Single-owner authentication

FitJournal AI uses Better Auth with its Prisma adapter, a database-backed session, email/password sign-in, and Argon2id password hashes. Public signup and password-reset flows are disabled. Production authentication fails closed if `BETTER_AUTH_SECRET` or the canonical HTTPS `BETTER_AUTH_URL` is missing. The session cookie is HttpOnly, SameSite=Lax, Secure in production, and lasts seven days; sessions are checked against PostgreSQL on each request (cookie cache disabled). Login attempts are limited using Better Auth's database-backed rate-limit table.

Better Auth stores database rate-limit timestamps as epoch milliseconds. `AuthRateLimit.lastRequest` therefore uses PostgreSQL `BIGINT`; a narrow Prisma query extension converts Better Auth's numeric milliseconds to/from Prisma `BigInt`. The auth Prisma adapter does not enable guessed relation joins because its `AuthAccount` model name does not match the domain relation field name (`accounts`); Better Auth performs compatible explicit reads instead.

## Identity and authorization

`AuthUser` stores login identity and maps one-to-one to the existing domain `User` through `domainUserId`. `singletonKey` has a unique `owner` value so PostgreSQL prevents creation of a second identity. Existing development `User` IDs and their journal relationships are preserved. The app resolves `domainUserId` from the validated Better Auth session on the server. Feature service instances receive that resolver; browser input never supplies a trusted user ID. Authenticated pages are in the `(app)` route group, which keeps their existing public paths while allowing `/login` to omit the dashboard shell. Pages redirect for usability, while the server data services and AI actions enforce the owner session at their own boundary.

Local development retains its previous fixed-user behavior when no session exists, unless `FITJOURNAL_DEV_AUTH_BYPASS=false` is set. This fallback is impossible in production. The flag affects page and service owner resolution only; it does not change Better Auth password verification. Set it to `false` locally to exercise the login screen (otherwise the local owner bypass may redirect away from `/login`).

## Owner provisioning

After the reviewed migration has been approved and applied to a fresh database, set `OWNER_PROVISIONING_ENABLED=true` only for the provisioning command and run:

```sh
pnpm owner:provision
```

The CLI requires an interactive TTY, normalizes the email, asks for `PROVISION OWNER`, reads and confirms the 12–128 character password without echoing it, hashes with Argon2id, and creates the auth identity/account plus a domain `User` if the database is empty. It reuses exactly one existing domain `User`, preserving local data, and refuses ambiguous multiple users or a second owner. Rerunning with the same email is a no-op; a different email is rejected. It creates no journal or demo records. Never put the password in shell arguments, source code, logs, or committed environment files.

The CLI has a Node-compatible import path: it loads the password implementation from `password-core.ts` and creates its own Prisma PostgreSQL adapter client only after environment checks and secure password entry. It does not import the Next.js-only `server-only` database or password entry modules. You can verify startup/configuration safely without database access using `OWNER_PROVISIONING_ENABLED=false pnpm owner:provision`; it should stop with a configuration message before prompting or connecting.

## Change the owner password

To replace the already-provisioned owner password, run this command interactively:

```sh
OWNER_PASSWORD_CHANGE_ENABLED=true pnpm owner:change-password
```

The CLI requires the exact phrase `CHANGE OWNER PASSWORD`, asks for the current password and verifies its Argon2id hash before requesting a replacement twice. Input is hidden, the replacement must contain 12–128 characters, and the credential update plus deletion of every owner session run in one serializable transaction. The command updates only the single Better Auth `credential` account. It refuses a missing owner, multiple owner records, or missing/ambiguous credential rows. All sessions are then revoked, so the owner must sign in again. Do not pass passwords in environment variables or command-line arguments. The script is Node/tsx-compatible and does not import Next.js `server-only` modules.

For an empty production database, apply the repository migrations with the later approved deployment procedure, then provision the owner once. Do not run the development seed in production.

## Migration review status

`prisma/migrations/20261111000000_owner_auth/migration.sql` is additive. It creates `AuthUser`, `AuthSession`, `AuthAccount`, `AuthVerification`, and `AuthRateLimit`, their indexes, and foreign keys from auth records to the existing domain user. It does not update, delete, or backfill existing rows. This migration has been applied; `pnpm db:status` reports the schema current and `pnpm test:db` passed on the isolated test database.

`20261111120000_better_auth_rate_limit_epoch_ms` converts only `AuthRateLimit.lastRequest` from `TIMESTAMPTZ(3)` to `BIGINT` epoch milliseconds, preserving the represented millisecond values. It is applied to the isolated `fitjournal_test` database by `pnpm test:db`; the configured development database still has this migration pending and must be migrated after reviewing its SQL.

## Session revocation and recovery

Logout revokes all sessions for the owner and then clears the current session cookie. Sessions are also revocable through Better Auth's authenticated session management endpoints. There is no public reset link. For password recovery, use a separately reviewed, one-time administrative procedure that rotates the Argon2id credential and revokes sessions; do not expose an unauthenticated reset endpoint.

## Required server environment names

- `DATABASE_URL`
- `BETTER_AUTH_URL`
- `BETTER_AUTH_SECRET` (at least 32 random characters)
- `OWNER_PROVISIONING_ENABLED` (temporary, only while running the CLI)
- `OWNER_PASSWORD_CHANGE_ENABLED` (temporary, only while running the password-change CLI)
- `FITJOURNAL_DEV_AUTH_BYPASS` (development only; production ignores it)

Do not use `NEXT_PUBLIC_` prefixes for authentication or database settings. Do not log cookie values, session tokens, passwords, or the secret.
