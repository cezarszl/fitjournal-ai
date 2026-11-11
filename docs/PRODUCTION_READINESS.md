# FitJournal AI — Production Readiness Audit

> **Superseding status (Sprint 12D, 2026-11-11):** This file is the original Sprint 12A audit and contains historical findings/plans that are no longer current. Since that audit, single-owner Better Auth, owner provisioning, and durable post-login Strava sync were implemented; the owner and eight migrations are reported applied to production Neon. Current deployment decisions, environment status, fixed security issues, manual gates, and the readiness recommendation are maintained in [DEPLOYMENT.md](./DEPLOYMENT.md). The production application has not yet been deployed. A current-policy review identified a blocker between the app's persistent/analytics/AI use of imported Strava data and the [Strava API Policy](https://www.strava.com/legal/api_policy); keep production Strava disabled until resolved. Do not use old statements below that say authentication or the Strava sync migration is still pending as current status.

**Audit date:** 2026-11-11  
**Scope:** Static repository/security review, current official vendor documentation review, and requested automated verification. This is a plan only. No application code, Prisma schema, migrations, credentials, or local journal records were changed.

## 1. Executive summary

The application is **not ready for an internet-facing deployment**. Its feature services are user-scoped in their Prisma queries, but their default identity is the fixed `LOCAL_USER_ID`; there is no login, session, owner authorization, route protection, or login throttling. Deploying the current build would expose private journal data and allow anonymous use of paid AI actions. Strava routes also explicitly reject production hosts and redirect to a localhost callback.

The data model is a useful foundation: every journal row already carries an owner relation, imported Strava activities share the same `Activity` rows as manual records, and the unique `(userId, externalActivityId)` constraint provides import idempotency. A fresh empty production database means there is no need to copy or transform development records. Apply the existing migration history to that new database in a later approved deployment sprint, then provision exactly one owner without running the development seed.

**Recommended direction:** add one maintained authentication boundary (Better Auth with its Prisma adapter, database-backed sessions, email/password enabled and signup disabled), map the authenticated identity to the existing domain `User`, and require that mapping in pages, Server Actions, API routes, and service entry points. Keep local development identity bypass strictly development-only. For login-triggered Strava work, write an idempotent job/outbox record and publish a durable message; let a bounded worker perform the existing import operations. Vercel Queues is now available on all plans but remains beta. Vercel Hobby Cron is once per day, so it is only a recovery mechanism, not a timely job trigger.

**Readiness gates before beta:** authentication and owner checks, auth/login/AI abuse controls, production-safe OAuth origin and callback configuration, one-time OAuth state consumption, durable sync and tombstone-safe tests, production migrations on an empty database, owner provisioning, tested backup/restore, and live HTTPS mobile/accessibility review.

## 2. Critical security blockers

| Severity | Finding | Evidence and consequence | Required before public HTTPS |
| --- | --- | --- | --- |
| **Critical** | No authentication or route guard | No `proxy.ts`, middleware, auth library, sign-in route, or session resolver exists. The pages render application data without an authenticated owner check. | Add login and enforce a valid owner session on every protected server entry point. A redirect alone is not authorization. |
| **Critical** | Fixed local identity used for reads and writes | `src/lib/db/local-user.ts` exports `LOCAL_USER_ID = "local-development-user"`; Journal, Goals, Food Library, Statistics, Strava, and timezone services resolve it directly. | Resolve the domain `User.id` from the server-verified session. Never accept a user ID from a client request. Remove production fallback to the fixed ID. |
| **Critical** | Unauthenticated mutations and paid AI endpoints | Meal/activity/weight/food/goals/Quick Entry/Coach/Strava Server Actions have no shared owner authorization. `analyzeQuickEntryAction` and `analyzeCoachAction` can invoke OpenAI when configured; there is no account-level rate limit or usage quota. | Authenticate and authorize inside each action/service. Add request/input bounds, owner-level AI quotas, rate limiting, and cost alerts before enabling `AI_PROVIDER=openai` in production. Keep mock mode for CI. |
| **High** | Strava OAuth cannot work in production and is not owner-bound | `src/features/strava/config.ts` fixes the redirect to `http://localhost:3000/api/strava/callback`; connect and callback require host `localhost:3000`; connect requires origin exactly `http://localhost:3000`; callback redirects to localhost. This blocks production HTTPS and is not an authentication control. | Permit only configured canonical origins, require the authenticated owner before connect/disconnect, keep callback URI exact and HTTPS, and continue validating OAuth state, scopes, and athlete ID. Preserve local development config separately. |
| **High** | OAuth state has no atomic server-side consume | State is HMAC signed, random, cookie-bound, and expires after five minutes. Callback clears the cookie, but `consumeOAuthState` only verifies a value and can accept the same valid cookie/state more than once until expiry (for example, concurrent callbacks). | Add a persisted or otherwise atomic one-time nonce consume with expiry, bound to the owner/session and OAuth purpose. Reject replay and cross-session callback. |
| **High** | No login abuse protection | There is no authentication endpoint, password verifier, generic failure behavior, credential stuffing control, or per-IP/account attempt budget. A single-owner account remains a public password target. | Use a maintained library, Argon2id password hashes, generic failures, adaptive/IP+account rate limits, and alerting. Avoid permanent account lockouts that allow denial of service. |
| **High** | No deployment security headers or CSP policy | `next.config.ts` only installs next-intl; there are no configured CSP, HSTS, frame, MIME-sniffing, or referrer policies. A Vercel domain gives HTTPS, but application security headers are not configured in this repository. | Establish a CSP compatible with Next.js scripts and charting, HSTS after the canonical HTTPS domain is final, `frame-ancestors`/frame protections, `nosniff`, and a conservative referrer policy. Test OAuth and PL/EN after setting them. |
| **Medium** | Existing origin protection is uneven | Strava Server Actions add an explicit localhost Host/Origin check. Other feature actions do not implement their own check. Next.js Server Actions provide origin/host protections, but custom API handlers and auth/webhook routes still need deliberate CSRF/origin policy. | Preserve framework protections; configure trusted proxy/host handling, canonical host checks for cookie-authenticated mutation routes, SameSite cookies, and explicit CSRF/origin checks on any custom mutation endpoints. Keep signed webhook/job verification separate from browser CSRF. |
| **Medium** | Production Strava webhook is absent | `docs/STRAVA.md` already records the local-only limitation. Current Strava guidance says apps need webhooks to learn deauthorization, and the webhook guide requires a public callback, a validation GET that echoes the challenge, and prompt POST acknowledgement. | Implement and verify the production webhook before public beta; process deauthorization and privacy/deletion events promptly and idempotently. |

### Existing strengths and limitations

- Prisma ownership relations and service checks are already present. The gap is identity resolution and enforcement at the entry boundary, not a need for a second data layer.
- Server Actions validate most feature payloads with Zod and do not accept client `userId`. This is valuable but is not authorization.
- Locale and theme cookies are `HttpOnly`, `SameSite=Lax`, root-path cookies and become `Secure` in production. They are preferences, not session cookies. Keep their behavior independent of authentication.
- Strava tokens are encrypted at rest with AES-256-GCM using server-only `STRAVA_ENCRYPTION_KEY`; tokens are not sent to client components. A lost key currently requires reconnecting. The key must be stored and backed up separately from the database and rotated by decrypting/re-encrypting under a controlled dual-key procedure.
- OAuth currently has state signing/expiry and callback cookie clearing, and checks required Strava scopes. Those controls should be retained and strengthened, not replaced by a broad origin bypass.
- The integration-test setup checks that the URL is the isolated local `fitjournal_test` database before migrating it. No production deployment command was run in this audit.

### Route and mutation inventory

| Surface | Current entry points | Production requirement |
| --- | --- | --- |
| Pages | `/`, `/journal/[date]`, `/statistics`, `/goals`, `/foods`, `/integrations/strava` | Protect all data-bearing pages with an owner session. `/` may redirect to the owner’s Berlin-local current date only after resolving that owner. |
| Meals | `saveMealAction`, `deleteMealAction` | Require owner; revalidate submitted date only after server validation; preserve service ownership check. |
| Activities | `saveActivityAction`, `deleteActivityAction` | Require owner; preserve source restrictions, imported activity identifiers, tombstones, and ownership. |
| Weight and goals | `saveWeightAction`, `deleteWeightAction`, `saveGoalsAction` | Require owner; preserve unique owner/date weight rule and nullable goal semantics. |
| Food library/templates | `searchFoodProductsAction`, product create/update/delete, template create/update/delete/save/apply actions | Require owner for reads and writes; re-check ownership of every product/template/meal ID in the persistence service. |
| AI Quick Entry | `analyzeQuickEntryAction`, `approveQuickEntryAction` | Require owner for both analysis and approval. Analysis may incur OpenAI cost but must not write. Approval revalidates the draft and uses the existing transaction. Add rate and spend budgets. |
| AI Coach | `analyzeCoachAction` | Require owner; keep explicit action, structured response validation, data minimization, no persistence, and add per-owner/provider quotas. |
| Strava | connect/callback route handlers; load/import/sync/disconnect actions | Require the owner for connect, read, import, sync, and disconnect. Callback additionally validates server-stored one-time state, exact configured origin/redirect and athlete identity. Signed webhook/queue endpoints use their own verification, not browser session cookies. |
| Preferences | `setLocaleAction`, `setThemeAction` | Inputs are constrained to `pl/en` and `light/dark`, and cookies are preference-only. Retain cookie flags; rate/auth protection is not a primary data boundary here. |

The standard feature actions do not currently call a shared `requireOwner`. Strava actions use a localhost-specific origin/host guard, while Next.js Server Actions rely on framework same-origin protections. No separate CSRF token/origin implementation was found for other application actions; after adding sessions, preserve Next.js protections and explicitly protect custom route handlers and any action transport/configuration that bypasses them.

## 3. Proposed owner authentication architecture

### Library and session strategy

Use **Better Auth** with its Next.js App Router handler and Prisma adapter. Its current official documentation describes email/password authentication, configurable custom password hashing, signup disablement, database-backed sessions, session expiry/refresh, and session revocation. Configure the password hasher explicitly for **Argon2id** (rather than relying on an undocumented/default algorithm), with parameters benchmarked on the deployed Node runtime. Pin a reviewed stable release at Sprint 12B implementation time and generate its schema from that exact release.

Set email/password on, `disableSignUp: true`, and do not expose any invitation or registration UI/API. Use one owner, no role system. No password-reset email flow is required for the first private beta; owner recovery is a secure offline provisioning/reset procedure. If a reset flow is later added, it must use short-lived single-use tokens and revoke active sessions.

Prefer the library’s database-backed session cookie over a self-contained JWT. Use a host-only cookie with `HttpOnly`, `Secure` in production, `SameSite=Lax`, `Path=/`, and a seven-day expiry with at most daily renewal. Logout revokes the current DB session. Password reset/change or suspected compromise revokes all sessions. Avoid session-data cookie caching until the server-side authorization path is tested, so revocation takes effect promptly. Do not store Strava/OpenAI tokens in the auth session or expose them to the browser.

### Domain-user mapping and authorization boundary

Keep existing `User` as the owner of journal data and resolve it from the server-verified auth session. A small one-to-one `AuthUser` ↔ domain `User` mapping allows Better Auth’s required identity fields to live in its generated auth tables without changing the local development user row or forcing a fabricated email into it. Only a single mapped owner may be provisioned. On every protected operation:

1. Load and validate the session using the auth library on the server.
2. Resolve the mapped domain `User` row and ensure it is active.
3. Pass that resolved domain ID into the feature service context.
4. Perform owner-scoped reads/writes and validate ownership of edited IDs.
5. Return a generic unauthorized response/redirect without revealing whether records exist.

Protect pages for usability in `src/proxy.ts` (Next.js 16 convention), but repeat authoritative checks in Server Actions, route handlers, and service entry points. Exclude `/api/auth/*`, Strava OAuth callback, signed queue/webhook endpoints, login, and framework assets only as necessary; those endpoints each need their own explicit verification. Do not rely on proxy redirects as the only control.

For local development, preserve the current seeded local identity behind an explicit development-only bypass that fails closed when `NODE_ENV=production`; make the production build/runtime reject that bypass. This lets the existing local database and development workflow continue without letting production silently use `LOCAL_USER_ID`.

### Secure one-owner provisioning

Create a one-time `pnpm owner:provision` CLI/setup command that:

- Runs only against an explicitly selected production database and refuses a non-empty/multi-user application state.
- Reads email and password interactively from a TTY (password hidden), never command-line arguments, shell history, source, logs, or a committed seed.
- Creates the Better Auth identity with an Argon2id hash and links it to the single domain `User` inside a transaction.
- Creates no meals, goals, weights, activities, sample food, or Strava records.
- Refuses to overwrite or create a second owner. Password changes use a separate authenticated/recovery operation.
- Prints only success/failure and a redacted account identifier.

Do not use `prisma db seed` in production. The existing development seed remains local-only.

## 4. Proposed Prisma schema changes

No schema or migration was changed in Sprint 12A. Review the exact generated schema and migration SQL with the owner in Sprint 12B before applying it.

Minimum additive shape:

| Model/field | Purpose |
| --- | --- |
| `AuthUser` | Better Auth identity: unique normalized email, display name, verification state, timestamps, and a unique relation to one existing domain `User`. The ID may remain a string. |
| `AuthAccount` | Better Auth account record for the `credential` provider; stores the Argon2id password hash in the library’s expected password field. No external OAuth provider is needed for app login. |
| `AuthSession` | Opaque random session token (unique), mapped auth-user ID, expiry, creation/update, and optional IP/user-agent metadata as supported by the library. Do not log or expose its token. |
| `AuthVerification` | Use the generated Better Auth model where required for library compatibility/future secure verification flows; no public signup or email flow is enabled by this model alone. |
| `User.authIdentity` | Optional inverse one-to-one mapping. Existing local `User` rows remain intact and unmodified. Production provisioning creates exactly one linked identity. |
| `StravaSyncJob` | Durable login-triggered job/outbox state: owner, unique login session/event key, status, requested/started/finished timestamps, attempt count, next-attempt time, fixed window end, lower-bound/checkpoint, page cursor, counters, safe error code, lease owner/expiry. Add unique idempotency key and indexes for claimable jobs. |
| `StravaSyncState` | One row per owner: import start-date snapshot, last fully scanned-through instant, overlap duration/version, last success, last error, and optional current job pointer. This distinguishes durable sync progress from activity rows. |

No new activity table is needed. Continue writing imported rows to `Activity`, preserving `source=STRAVA`, original external ID, UTC source timestamp, `durationSeconds`, `elapsedDurationSeconds`, Decimal distance/elevation, and the existing unique `(userId, externalActivityId)` constraint. Use existing `deletedAt` tombstones to prevent automatic recreation. If auth library’s generated table names/relations differ from this sketch, prefer its supported Prisma schema and use the smallest safe mapping to domain `User`; do not hand-maintain internals that the library expects to generate.

Migration strategy: additive tables, nullable mapping relation on existing `User`, indexes/uniqueness, and foreign keys. Do not drop or rewrite journal rows. Validate the migration on a disposable branch/database and the isolated `fitjournal_test`; later apply it to local development only after review, and to the new production database with `prisma migrate deploy` in a serialized release step. No reset, truncate, or data export is part of this plan.

## 5. Automatic post-login Strava synchronization

### Trigger and durability

- Trigger once after a **new successful owner sign-in/session creation**. Do not trigger on page rendering, `getSession`, cookie refresh, token refresh, tab reload, failed login, or ordinary navigation.
- Persist a sync job/outbox row with a unique key derived from the new auth session ID (or a dedicated login-event ID); then publish that job ID to a durable queue. Queue delivery is at-least-once, so every worker step must be idempotent.
- Do not hold the login response open while calling Strava or importing records. Authentication remains successful if Strava, token refresh, or the queue provider is unavailable. Queue publication failure leaves the durable job pending for recovery and records a safe status.
- Use Vercel Queues only after reviewing and accepting its current **beta** status, delivery guarantees, retention, pricing/limits, and operational dashboard. It is documented as available on all plans and supports durable at-least-once delivery and retry. An alternative is a managed durable queue with signed callbacks. Do not use an unawaited promise or Next.js `after()` as the reliability mechanism.
- Use a database lease/advisory lock per owner to prevent overlapping workers. Keep chunks within the deployed Vercel Function max duration, checkpoint progress transactionally, and enqueue continuation work. Retries use bounded exponential backoff with jitter for transient failures only; no tight retry for 401/403 or 429. Store status/counters for the next signed-in UI view. Login/dashboard access never waits on a sync.

### Start date, timezone, overlap, and catch-up

Set server-only `STRAVA_IMPORT_START_DATE=2026-11-12`, validated as a real strict `YYYY-MM-DD`. Interpret it as a Berlin calendar date. Compute the UTC instant for the start of that local day with the existing timezone helpers (for this date Europe/Berlin is UTC+1, so the boundary is 2026-11-11T23:00:00Z); do not hardcode an offset because daylight-saving changes apply to other dates.

For every fetched activity, derive its `Europe/Berlin` calendar date from Strava’s original UTC `start_date` and reject it from **automatic** import if that date is before the configured start date. This row-level check is mandatory even if the API query uses an `after` parameter. Clamp every API lower bound and overlap to the computed start-of-day instant. Existing explicit user-selected import remains a deliberate manual action; automatic sync must never pull older workouts.

For bounded catch-up:

1. On the first eligible login, set the lower bound to the configured local-day start and freeze an upper bound for the job.
2. On later logins, query from `max(startOfTrackingDay, lastFullyScannedThrough - overlap)` through the frozen upper bound. Use a small configurable overlap (for example seven days) for late uploads/edit timing; the clamp guarantees it never crosses the start date.
3. Request Strava pages in bounded chunks (for example at most three pages / 60 summaries per invocation), re-fetch each candidate detail before importing, and save the next page/window cursor after every completed page. Continue by another durable queue message until the fixed window is exhausted.
4. Advance `lastFullyScannedThrough` only when all pages in the frozen window complete. On transient failure or deployment termination, retry from the last completed page; unique activity IDs make replay safe. The overlap catches delayed uploads on future login syncs.
5. Enforce `max(eligibleDate, queryAfter)`, 30-day-style bounded work windows where helpful, a maximum pages/work-unit budget, and account for API page shifting by the overlap and duplicate key.

Process only supported, unambiguous types. Skip unsupported sports with reason codes. For probable manual duplicates, record `NEEDS_REVIEW` and do not auto-import or ask the background job to guess. Never restore tombstones during automatic sync. For 429, pause until Strava’s reset/cooldown header, persist the retry time, and leave the login successful. On 401/403, mark the connection `RECONNECT_REQUIRED`/`SCOPE_REQUIRED`; do not repeatedly retry. Missing connection means `SKIPPED_NO_CONNECTION` and must not affect login.

Retain the manual Strava discovery/import/sync controls. Manual sync should call the same import mapping and journal service, preserve explicit duplicate confirmation, and report counts. Whether a user-selected historical manual import should be subject to the start-date floor is separate from the owner’s explicit rule against *automatic* pre-start import; keep explicit manual behavior intentional and visible.

Because all successful automatic imports use the existing `Activity` rows and `DailyLog` date handling, Statistics and AI Coach continue to include them through their current queries exactly once. Do not create a source-specific analytics path.

## 6. Vercel and Neon compatibility assessment

### Vercel Hobby

- Next.js 16 App Router and Node.js route handlers/Server Actions fit Vercel’s Next.js deployment model. Use Node runtime for Prisma and Strava; run functions in a region close to Neon.
- Vercel Hobby is limited to personal, non-commercial use. A private personal tracker appears consistent with that scope, but confirm the current Vercel terms for the owner’s exact use before deployment. Internet accessibility does not remove the need for owner authentication.
- Current Hobby docs list 10-second default / 60-second configurable maximum for ordinary functions; current fluid-compute docs also state 300 seconds default and max for Hobby. Because official Vercel pages currently surface these different contexts/configurations, set conservative per-route `maxDuration` and confirm the effective project/runtime limit in a preview deployment before designing a long job. Keep sync chunks comfortably under the effective cap.
- Vercel Cron is available on Hobby but its minimum interval is once per day with per-hour scheduling precision. It is not a timely login-sync trigger. Use it only as recovery for pending outbox rows; a durable queue/worker is required for prompt post-login catch-up.
- Vercel Queues is currently beta and documented as available on all plans, including Hobby, with durable delivery and at-least-once retries. It appears technically suitable for the one-user low-volume sync, but beta status is an operational dependency. Confirm access, terms, retention, limits, alerting, and billing in the owner’s Vercel project before selecting it. If beta is unacceptable, choose an external managed queue/worker or move the app to a plan/host with a durable worker. Never use fire-and-forget request work.
- Hobby usage caps can suspend/limit features after included quotas; monitor function duration/invocation budgets, queue consumption, build use, and logs. Add cost alerts where supported. If the app becomes commercial or needs guarantees/support, move to a paid Vercel plan before that change.

### Neon PostgreSQL

- Neon is PostgreSQL-compatible and supports Prisma ORM 7. Its current Prisma guide recommends the `@prisma/adapter-neon` serverless adapter, a pooled runtime URL, and a direct unpooled URL for CLI migrations. The project currently uses Prisma 7.10.1 with `@prisma/adapter-pg` + `pg`; verify this driver and pooler combination in a preview branch before deployment. Prefer the officially documented Neon adapter if it proves more reliable for Vercel serverless functions; this is a later compatibility change, not an audit edit.
- Maintain separate `DATABASE_URL` (pooled runtime) and `DATABASE_URL_UNPOOLED`/migration URL (direct, migration-only). Update `prisma.config.ts` to use the direct migration URL without printing it. Use Neon’s pooling endpoint for short-lived serverless application traffic and size the `pg` pool/concurrency to avoid exhausting compute connections.
- The Neon Free plan is designed for prototypes/side projects, scales to zero after five minutes, includes 100 CU-hours/project/month, 1 GB project storage and 5 GB egress, and offers only six hours of instant-restore history (capped at 1 GB), one manual snapshot, limited monitoring, and no spending notifications. That is too weak for the user’s stated requirement to plan backup/recovery before beta. Prefer Neon Launch at minimum for longer (up to seven-day) restore history and spending notifications, plus an independent scheduled logical backup stored outside the project. Neon's published plan labels Launch as startup/growing-team and Scale as production-grade; choose the actual plan based on an agreed recovery objective and acceptable cost.
- Before beta, configure and test an independent backup/export process, protect backup credentials separately, define RPO/RTO, retain encrypted copies, and perform a restore into a separate disposable Neon branch/database. A Neon restore/branch is useful but is not the only backup. Verify plan retention and restore window at provisioning because pricing and limits change.

Sources checked 2026-11-11: [Vercel Hobby plan](https://vercel.com/docs/plans/hobby), [Vercel function duration](https://vercel.com/docs/functions/configuring-functions/duration), [Vercel Cron schedule limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing), [Vercel Queues](https://vercel.com/docs/queues), [Neon plans](https://neon.com/docs/introduction/plans), [Neon Prisma ORM 7 guide](https://neon.com/docs/guides/prisma), [Prisma ORM 7 connection management](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/databases-connections).

## 7. Production environment variable checklist

Names only; values belong in the relevant provider’s encrypted environment-variable manager or a protected deployment secret store. Never put secrets in Git, client bundles, logs, screenshots, or chat.

- `DATABASE_URL` — pooled Neon runtime connection.
- `DATABASE_URL_UNPOOLED` — direct Neon migration connection; deployment migration job only.
- `BETTER_AUTH_SECRET` — high-entropy auth signing/encryption secret.
- `BETTER_AUTH_URL` — canonical HTTPS origin.
- `STRAVA_CLIENT_ID`
- `STRAVA_CLIENT_SECRET`
- `STRAVA_REDIRECT_URI` — exact production callback URL.
- `STRAVA_ENCRYPTION_KEY` — current AES-256-GCM token-at-rest key; backup and rotation procedure required.
- `STRAVA_IMPORT_START_DATE` — `2026-11-12` (non-secret configuration).
- `STRAVA_WEBHOOK_VERIFY_TOKEN` — webhook challenge verification secret.
- `CRON_SECRET` — authenticate any recovery schedule endpoint if one is used.
- `OPENAI_API_KEY`
- `OPENAI_MODEL`
- `AI_PROVIDER` — keep mock in preview/CI; enable `openai` only deliberately in production after auth, quota, monitoring, and billing controls.
- Queue credentials/configuration required by the selected Vercel or external queue product (use only its documented variable names when chosen).

Do not deploy `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, or local `TEST_DATABASE_URL` from `.env.example`; they are for local Compose/test only. Avoid `NEXT_PUBLIC_` prefixes for any credential, encryption key, DB URL, queue secret, or provider API key.

## 8. Strava production OAuth, webhook, and privacy requirements

1. Change the Strava developer app’s callback domain to the chosen public domain. Register exactly `https://<production-domain>/api/strava/callback`; configure the same URI in `STRAVA_REDIRECT_URI`. Keep the existing localhost URI/config available for local development through separate environment configuration. Do not derive OAuth redirect URLs from an untrusted `Host` header.
2. Keep the current minimum `activity:read` scope. Explain that `activity:read_all` includes Only You/private activities and broader privacy-zone-related access; request it only if the owner explicitly chooses that access. Verify returned scope and athlete ID on callback and every import/detail fetch.
3. Implement a public HTTPS webhook endpoint. Strava validates its subscription with a GET request containing `hub.mode`, `hub.challenge`, and `hub.verify_token`; compare the verify token in constant time and return the challenge in the required JSON shape promptly. For POST events, validate schema and subscription/owner identity, persist a compact idempotent event/job, and acknowledge HTTP 200 within two seconds. Do expensive fetch/import work asynchronously.
4. Process athlete deauthorization (`authorized: false`) by stopping jobs, invalidating the connection, and following Strava policy to remove retained Strava-derived data where required. Process activity deletion/privacy changes so private or deleted source data does not remain displayed contrary to the API agreement. Webhook processing must be idempotent and survive retries.
5. Strava explicitly encourages webhooks to learn about deauthorization and avoid excessive polling. Current default limits shown in its documentation are 200 total requests/15 minutes and 2,000/day, with 100 read requests/15 minutes and 1,000/day. Use actual response headers, persisted cooldown, and bounded requests; never poll in the background on a tight interval.
6. Keep origin/source attribution and Strava branding requirements, link labels, and source names compliant. Review the API Agreement and brand guidance before beta and again before any redistribution. Do not store GPS routes, streams, or precise coordinates.

Official references: [Strava OAuth scopes and callback](https://developers.strava.com/docs/authentication/), [webhook validation and events](https://developers.strava.com/docs/webhooks/), [rate limits](https://developers.strava.com/docs/rate-limits/), [developer getting started/API terms and webhook rationale](https://developers.strava.com/docs/getting-started/), [brand guidelines](https://developers.strava.com/guidelines/), [API Agreement](https://www.strava.com/legal/api).

## 9. Fresh production database initialization

1. Create a new Neon project/database/production branch in the selected region. Do not connect or export local development PostgreSQL. Keep the existing local Compose database and named volume for development.
2. Configure TLS, production-only database credentials, pooled runtime and direct migration URLs. Limit who can read/edit them. Use a migration-capable role only in the release workflow and a least-privilege runtime role if supported by the chosen migration/ownership strategy.
3. Deploy from the reviewed repository. Generate Prisma Client during build; run `prisma migrate deploy` once as a serialized release step against the new, empty production database. Never run `migrate dev`, `db push`, seed, reset, truncate, or copy local records in production.
4. Verify `_prisma_migrations` and expected tables/constraints, and verify application tables contain no journal/demo rows before owner provisioning.
5. Run the secure one-time owner provision command against the production URL. It creates the sole auth identity and domain `User` association only. Do not run `pnpm db:seed`.
6. Verify owner login/logout/session expiry and rejection of anonymous page/action/API access. Verify no public signup route works. Confirm app can still log in with Strava unavailable.
7. Configure production Strava callback, encryption key backup, webhook subscription, and `STRAVA_IMPORT_START_DATE`. Do not auto-sync until the date guard and queue path pass mocked tests and staging review. Automatic sync must not import activity dates earlier than `2026-11-12` Berlin time.
8. Configure AI provider explicitly. Prefer `AI_PROVIDER=mock` in preview. Enable paid calls only after login, rate/cost controls, alerts, privacy review, and a deliberate owner confirmation.
9. Configure backups and restore exercise before any beta data is entered. Record RPO/RTO and confirm restore creates a separate branch/database without touching local development.

## 10. UI and mobile audit findings

This pass reviewed the App Router page/component source and responsive classes; it did not use a real device/browser viewport or alter pages. Therefore items below distinguish source-confirmed behavior from visual QA still needed. Desktop/tablet/mobile screenshots at 320, 375, 400, tablet, and desktop remain a Sprint 12D verification requirement.

| Severity | Finding | Evidence / follow-up |
| --- | --- | --- |
| **Critical** | Every dashboard route must be hidden until owner authentication is implemented. | `/journal/[date]`, `/statistics`, `/goals`, `/foods`, and `/integrations/strava` are server-rendered without an auth gate. This is primarily a security finding, but directly affects all UI entry paths. |
| **High** | Production Strava connect/disconnect is unavailable with current localhost guards. | The connect form posts to `/api/strava/connect`; route, callback redirect, and action guard are pinned to localhost. Replace only in an approved implementation sprint and test the exact HTTPS callback. |
| **Medium** | AI Coach/Quick Entry are prominent cost-bearing interactions but currently have no authenticated-user quota/status control. | Login and AI action quotas must be implemented before the real provider is enabled publicly. UX should explain provider mode, limits, transient provider failures, and whether a request may incur cost. |
| **Medium** | Strava browsing currently exposes account metadata such as athlete ID and raw granted scope strings. | After owner auth, keep this view owner-only and present scopes in human language; avoid unnecessarily displaying identifiers. Existing Strava card does show activity source/status. |
| **Low** | Responsive behavior appears intentionally mobile-first in source (collapsing navigation, minimum control heights, wrapping cards, min-width chart containers), but no viewport-level overflow proof was performed in this audit. | Verify 320/375/400 px and landscape/tablet widths, long Polish labels, large activity/product names, keyboard focus, VoiceOver/NVDA, and chart tooltips in the next QA pass. |
| **Low** | The previously known navigation issue over LAN depends on host/origin behavior and is not a production HTTPS criterion. | Keep localhost-only development checks separate from canonical production host checks; do not solve LAN access by loosening production host validation. |

No UI redesign was performed. Existing journal, charts, goals, food products/templates, and Strava components use the shared design system and localized PL/EN copy. The most material deployment-facing UI work is the login screen, owner session controls, clear AI cost/mode communication, and sync progress/recovery status.

## 11. Ordered implementation plan: Sprints 12B, 12C, 12D

### Sprint 12B — Owner authentication and security boundary

1. Select and pin the reviewed Better Auth version; verify Next.js 16/React 19/Prisma 7 compatibility and Node runtime. Define generated auth model mapping to the existing domain `User`.
2. Review additive Prisma schema and SQL migration with the owner before applying. Preserve existing `User` and all development journal data. Add auth identity/session/account/verification tables and one-to-one domain mapping only.
3. Configure email/password, explicit Argon2id custom hashing, signup disabled, database-backed sessions, cookie attributes and expiry. Add localized login/logout UI, generic failures, and secure CLI owner provisioning.
4. Build server-only `requireOwner`/domain-user resolver. Protect pages, every feature Server Action, route handler, and service entry point. Include ownership tests for IDs, foreign records, anonymous access, expired/revoked sessions, and local-dev bypass fail-closed in production.
5. Add login rate limiting and AI Quick Entry/Coach quotas. Add security headers/CSP, canonical origin checks, CSRF policy, safe auth logging, no secret/error detail leaks, and security review checklist.
6. Add tests for Argon2id verification, disabled signup, session creation/expiry/logout/global revocation, one-owner constraint, provisioning idempotency/refusal, CSRF/origin behavior, and no access to local data without a session.
7. Do not deploy. Apply the reviewed migration only to local dev and isolated test DB after explicit schema review; retain all local rows.

### Sprint 12C — Durable automatic Strava sync

**Implementation status:** code and an additive migration proposal have been prepared. The migration remains unapplied pending owner review. The implementation uses the Better Auth successful email sign-in hook, PostgreSQL job/cursor rows and the official Vercel Queues SDK; see `docs/STRAVA.md` for operational behavior and current Beta caveats.

1. Review additive `StravaSyncJob`/`StravaSyncState` schema and migration SQL before applying; retain current `Activity` model and unique external ID constraint.
2. Add strict `STRAVA_IMPORT_START_DATE` parsing and DST-aware Berlin day-boundary helper. Test 2026-11-12 boundary and events around Berlin midnight/DST. Reject every automatic candidate whose Berlin-local date is earlier.
3. Extract a server-side import operation reusable by manual actions and background workers. Re-fetch activity details, verify athlete ownership, map only supported types, skip tombstones and unsupported sports, and put ambiguous manual duplicates into review without import.
4. Add coalesced job creation triggered only after a new successful auth session. Persist the job/cursor before publishing durable queue messages; queue dispatch failure must not fail login. Vercel Queues is the selected mechanism for this implementation, subject to accepting its current Beta status and configuring Vercel project credentials.
5. Implement bounded page chunks, a 30-day delayed-upload overlap clamped to the tracking boundary, resumable cursors, owner-level lock/lease, per-activity idempotency, retry/backoff and rate-limit cooldowns. Missing/revoked Strava access never blocks login.
6. Add progress/result reporting on the next dashboard load plus a manual sync button. Keep manual duplicate confirmation and tombstone restore explicit. Never automatically import older history or restore deleted items.
7. Test queue duplicate delivery, concurrent logins, worker timeout/resume, partial pages, 401/403/429, token refresh rotation, delayed upload overlap, manual duplicates, tombstones, unsupported sport, and imported activity inclusion in Statistics/AI Coach exactly once. Mock all Strava HTTP. Do not apply the migration or run `pnpm test:db` until the SQL is reviewed and approved.

### Sprint 12D — Fresh production deployment and private beta

1. Complete live responsive/accessibility review at all requested widths, PL/EN and both themes; verify no horizontal overflow, keyboard navigation, screen-reader labels, loading/error/auth states, and mobile OAuth return.
2. Choose Vercel Hobby versus Pro based on current personal-use terms, effective function duration, queue beta acceptance, support/alerts, and cost controls. Choose Neon Launch or higher based on backup/restore needs; document exact RPO/RTO.
3. Create fresh, empty production Neon database; confirm there is no local `pg_dump`, seed, or journal data transfer. Apply reviewed existing and new migrations using serialized `prisma migrate deploy` only.
4. Configure names from §7 in the correct scopes; verify no secret is public, logged, or included in build output. Set canonical HTTPS URL, security headers, production Strava callback, webhook, queue and cron secrets.
5. Provision the sole owner with the one-time CLI; verify no public registration, anonymous reads/writes, or AI calls. Test login still works during Strava/AI outages.
6. Verify Strava date boundary with mocked/staging fixtures before allowing the real job to run; then manually connect the owner and inspect sync preview/status. Confirm no pre-2026-11-12 workout was imported automatically.
7. Configure independent backups, perform a restore to a new disposable branch, check app data integrity and recovery runbook, and verify local development DB remains unchanged.
8. Begin a two-week private beta only after all gates are signed off; monitor error rates, stale sync jobs, 401/429s, AI spend, Neon use, Vercel limits, and backup success daily during the first week.

## 12. Two-week private beta checklist

### Before day 1

- [ ] Owner-only login works from desktop and mobile HTTPS; no signup/registration endpoint is usable.
- [ ] Anonymous page, Server Action, API, IDOR, expired-session, and logout tests pass.
- [ ] Login failure responses are generic; rate limits and alerts are confirmed.
- [ ] Database is a fresh production Neon database, migrated from repository history only; no local records/demo seed.
- [ ] Exactly one owner is linked; owner provisioning path is disabled/guarded after completion.
- [ ] Production secrets are configured by name in provider secret storage and have no client exposure or logs.
- [ ] Strava OAuth callback is exact HTTPS, state replay is rejected, scopes are minimum, athlete identity is verified, and disconnect/session behavior is tested.
- [ ] Strava webhook validation/deauthorization is operational; worker queue, signature verification, retries, and outbox recovery are tested.
- [ ] Automatic date guard uses Europe/Berlin and blocks all pre-2026-11-12 activities. Tombstones and duplicate warnings are honored.
- [ ] Login succeeds and dashboard remains available while Strava is offline/429/revoked.
- [ ] OpenAI mode is deliberate; if enabled, request quotas, cost estimates, billing alerts and error handling are validated. Otherwise keep mock mode.
- [ ] Database backup and restore to separate branch are exercised; RPO/RTO and owner recovery runbook are recorded.
- [ ] HTTPS headers/CSP, cookie flags, canonical host behavior, and PL/EN/date formatting are reviewed.

### Daily, days 1–14

- [ ] Check sign-in failures, throttling, unusual AI usage, and any anonymous requests to protected endpoints.
- [ ] Check sync jobs for stuck leases, backlog age, page cursors, duplicate outcomes, unsupported activities, and rate-limit cooldowns.
- [ ] Confirm automatically imported workout dates are Berlin-local and on/after 2026-11-12; check latest successful checkpoint.
- [ ] Confirm deleted/tombstoned Strava activities do not reappear and manual duplicate candidates are held for review.
- [ ] Check Strava webhook/deauthorization delivery and queue retry/dead-letter state.
- [ ] Check Vercel function durations/usage, queue usage, Neon compute/storage/egress, and AI API spend against budget.
- [ ] Verify Vercel/Neon/queue backup and service health alerts are received by the owner.

### End of week 1 and day 14

- [ ] Perform another restore exercise or verify restore-point coverage without overwriting production.
- [ ] Review error logs for sensitive text, tokens, password material, or email leakage; fix any logging findings.
- [ ] Review mobile use in both PL and EN, both themes, including journal edit flows, Strava reconnect, and error/retry states.
- [ ] Review actual user experience of post-login sync and login availability; confirm worker failures never block sign-in.
- [ ] Reassess Hobby plan suitability and Strava/Neon/Vercel limits; upgrade before limits or commercial use require it.
- [ ] Decide whether beta can continue, needs a pause, or requires a security/backup/queue change before more data is recorded.

## 13. Audit verification and limitations

Verification was run against the current checked-out project:

| Command | Result |
| --- | --- |
| `pnpm typecheck` | Pass |
| `pnpm lint` | Pass |
| `pnpm test` | Pass — 49 files, 219 tests |
| `pnpm test:db` | Pass — 5 files, 20 tests; Prisma reported no pending migrations on `fitjournal_test` |
| `pnpm build` | Pass when rerun outside the sandbox. First sandbox build failed while parsing TypeScript `--showConfig`; rerun compiled successfully and generated all existing routes. |
| `git diff --check` | Pass after the readiness document was added. |

The database test script initially found PostgreSQL stopped. The existing Compose PostgreSQL service was started without removing its volume, then the guarded `test:db` script created/used only `fitjournal_test`. No development rows were reset, truncated, or deleted. No OpenAI or real Strava request was made. The UI audit was source-level only; real viewport/browser screenshots and assistive-technology QA remain for Sprint 12D.
