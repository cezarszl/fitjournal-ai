# Production deployment runbook

**Status:** preparation only. The production Vercel deployment has not been made. The existing Neon production database is real, contains the owner, and has the current eight migrations applied. This runbook must not be interpreted as authorization to deploy, migrate, provision, seed, or sync Strava.

**Critical Strava policy gate:** the current Strava API Policy (effective June 1, 2026) appears incompatible with this repository's existing Strava design: imported Strava activity data is persisted in the journal, included in analytics, and can be serialized to AI Coach input. The policy limits retention/cache, disallows Strava data in AI application operation and analytics/aggregation, and requires deletion when authorization is revoked. Do not enable production Strava OAuth/import/sync or send Strava-derived activity data to AI until the user has resolved this conflict (for example, obtained written clarification/approval from Strava or redesigned the feature and reviewed the effect on product requirements). See §4. This is a release blocker for Strava, not necessarily for deploying the rest of FitJournal with Strava disabled.

## 1. Deployment shape

The intended path is the existing GitHub repository linked to the existing Vercel project, with the existing Vercel-Neon integration supplying the production PostgreSQL URLs. Production starts with the already-created empty-schema database and its sole owner; local development data is not copied. Keep the local Docker Compose database and its volume for development.

Vercel's package build command runs `pnpm build`, currently `prisma generate && next build --webpack`. This generates the Prisma client from the checked-in schema before Next.js compiles. It does not run a migration, seed, owner provisioning, Strava request, or OpenAI request. Prisma CLI configuration uses `DATABASE_URL_UNPOOLED` when available and falls back to `DATABASE_URL` for local development. The application runtime uses `DATABASE_URL` (Neon's pooled connection); the CLI uses the direct URL for migration operations. Prisma 7 no longer uses the old Prisma 6 `directUrl` datasource field. Verify both URLs in Vercel without copying their values into chat, logs, or source control.

The `pg` driver adapter is reused as a module-scoped Prisma client with a small connection pool. PostgreSQL TLS certificate verification is not disabled in application code. Production server routes that use Prisma and native Argon2 run on the Node.js runtime. Do not switch these routes to Edge runtime.

References: [Vercel build configuration](https://vercel.com/docs/builds/configure-a-build), [Prisma Client generation](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/generating-prisma-client), [Prisma 7 PostgreSQL configuration](https://www.prisma.io/docs/orm/v7/reference/prisma-config-reference), [Neon with Prisma](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/postgresql).

## 2. Vercel project and production database

1. Confirm the GitHub repository and production branch are linked to the existing Vercel project. Use Vercel's Production environment for production-only settings; keep preview credentials/data separate.
2. Confirm the existing Neon integration injects `DATABASE_URL` (pooled runtime) and `DATABASE_URL_UNPOOLED` (direct CLI) into Production. Do not print either value. Confirm Neon is PostgreSQL 17 in Frankfurt and TLS remains enabled.
3. The production database was initialized already: the current eight Prisma migrations have been applied and the owner was provisioned. **Do not run `pnpm db:deploy`, `pnpm db:migrate`, `pnpm db:seed`, owner provisioning, or any reset command for this deployment.** A later schema change requires a separately reviewed migration and explicit approval.
4. Before deploy, verify the Vercel project's Root Directory, install command (`pnpm install --frozen-lockfile`), build command (`pnpm build`), Node.js runtime, and production branch. The repository package manager is pinned to pnpm 10.6.1.

Vercel Hobby is intended for personal, non-commercial projects; a private single-owner journal appears consistent with that use, but confirm current terms for the actual use. Function duration limits depend on plan and Fluid Compute configuration; this app sets the queue consumer to 60 seconds, which is within the current documented Hobby limit. Re-check limits if the plan, runtime, or compute setting changes. See [Vercel plans](https://vercel.com/docs/plans), [function limits](https://vercel.com/docs/functions/limitations), and [Hobby plan](https://vercel.com/docs/plans/hobby).

## 3. Production environment variables

Set values only in Vercel's encrypted Environment Variables UI or a controlled CLI session. Never paste secrets into an issue, commit, browser bundle, or chat. Statuses below describe information confirmed for this task, not a live inspection of secret values.

| Name | Required? | Kind | Purpose and production format | Status |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | Required | Secret | Neon pooled PostgreSQL URL with TLS; runtime application connections | Confirmed injected by Neon for Production; verify it remains mapped to the pooled endpoint |
| `DATABASE_URL_UNPOOLED` | Required for future CLI migrations; otherwise optional at runtime | Secret | Neon direct PostgreSQL URL with TLS, used by `prisma.config.ts` for Prisma CLI | Confirmed injected by Neon for Production; do not run migrations in this sprint |
| `BETTER_AUTH_URL` | Required | Config | Exact canonical origin `https://fitjournal-ai.vercel.app` | Confirmed set by user; recheck exact value in Vercel UI |
| `BETTER_AUTH_SECRET` | Required | Secret | High-entropy random secret, at least 32 characters; keep stable across deploys | Must be manually verified in Vercel; value not inspected |
| `FITJOURNAL_DEV_AUTH_BYPASS` | Required | Config | Must be `false` in Production | Confirmed `false` by user; production code also ignores bypass even if misconfigured |
| `OWNER_PROVISIONING_ENABLED` | Required | Config | Must remain `false` in Vercel; only temporarily enabled in an explicit local/admin CLI environment | Confirmed `false` by user |
| `OWNER_PASSWORD_CHANGE_ENABLED` | Required | Config | Must remain unset/false in Vercel; only explicit interactive admin CLI use | Verify absent/false in Vercel; not a production HTTP feature |
| `STRAVA_CLIENT_ID` | Required for Strava connection | Secret/config | Strava application client identifier | Must be manually verified; value not inspected |
| `STRAVA_CLIENT_SECRET` | Required for Strava connection | Secret | Strava application secret | Must be manually verified; value not inspected |
| `STRAVA_REDIRECT_URI` | Required for Strava OAuth | Config | Exact `https://fitjournal-ai.vercel.app/api/strava/callback` | Must be manually verified; code rejects noncanonical production values |
| `STRAVA_ENCRYPTION_KEY` | Required for stored Strava tokens | Secret | Base64-encoded 32-byte AES key; back up securely and do not rotate casually | Must be manually verified; value not inspected |
| `STRAVA_IMPORT_START_DATE` | Required for auto-import | Config | `2026-11-12`, interpreted as a Berlin calendar date and checked again before writes | Confirmed by user |
| `STRAVA_SYNC_QUEUE_REGION` | Required for queue placement | Config | `fra1`, aligned with Frankfurt Neon | Confirmed by user |
| `AI_PROVIDER` | Required | Config | Keep `mock` until cost controls and explicit enablement are approved | Confirmed `mock` |
| `OPENAI_API_KEY` | Optional while `AI_PROVIDER=mock` | Secret | Server-only project API key, only if paid OpenAI mode is later approved | Not required; do not configure for first deployment unless separately approved |

`VERCEL_OIDC_TOKEN` is a Vercel system credential used by the queue SDK, not a manually supplied application variable. Do not create or copy it yourself. In Project Settings, verify that system environment variables/OIDC are available to the deployment and that Vercel Queues is enabled for the project. `NEXT_PUBLIC_*` must never be used for any row marked Secret.

## 4. Strava OAuth and privacy

In the Strava API application settings, configure the callback domain as the bare host `fitjournal-ai.vercel.app` (not a URL path). Configure the production environment variable as the exact full callback `https://fitjournal-ai.vercel.app/api/strava/callback`. Keep local development configured separately as `http://localhost:3000/api/strava/callback`. The application chooses the environment's one canonical URI and does not accept a redirect target from browser input. It requests only `activity:read`; `activity:read_all` would permit Only You/private activities and is intentionally not requested.

OAuth start and callback require the authenticated owner. State is signed, short-lived, bound to owner and session, cookie-checked, and consumed once. Tokens remain encrypted at rest using `STRAVA_ENCRYPTION_KEY`. Verify the browser returns to the canonical production host after consent, cancellation, and error. Do not test with imported activities until the owner explicitly approves a real sync.

The callback implementation is production-origin-ready after the environment variables and Strava callback domain are manually verified, but **Strava data use is not production-ready** under the current published policy without resolving the compatibility issue above. The [Strava API Policy](https://www.strava.com/legal/api_policy) states that (1) Strava Data must not be used, directly or indirectly, in connection with AI application operation or analytics/aggregation; (2) its cache retention is limited to seven days and persistent storage is restricted; (3) data deleted on Strava must stop being displayed in the app within 48 hours; and (4) Strava Data and derived personal data must be deleted after the user's authorization is revoked or on request. The existing app persists imported activities, aggregates them with manual workouts in Statistics, and its AI Coach receives activity records. That product behavior conflicts with the policy text as currently published. Written guidance from Strava or a product/data-flow redesign is required before enabling Strava in production; user consent alone does not remove these policy restrictions.

The current app also has no published privacy-policy/consent page or clear Strava-data deletion-request and confirmation workflow. The API Policy requires the app to disclose data types and collection methods, explain consent withdrawal and data deletion requests, provide access to the user's collected data, and provide written deletion confirmation. Add the required disclosures and verified deletion path before any Strava use; review the current policy with the intended single-owner/private use in mind.

The app currently does **not** implement Strava webhooks. Strava's [Getting Started](https://developers.strava.com/docs/getting-started/) says API terms require webhooks to learn about deauthorization; the [webhook guide](https://developers.strava.com/docs/webhooks/) says to acknowledge POST events within two seconds, supports deauthorization and activity deletion/privacy events, and requires subscriptions to be provisioned/validated. After the policy conflict is resolved, implement webhook validation, idempotent event handling, deletion/deauthorization propagation and a written deletion confirmation path before enabling the integration. Check current terms again at release time.

## 5. Vercel Queues

The sync consumer is `src/app/api/queues/strava-sync/route.ts`; `vercel.json` declares a `queue/v2beta` trigger for topic `fitjournal-strava-sync` with `maxDuration: 60`. This is the current documented trigger form. Vercel Queues currently documents Beta availability on all plans, private queue-triggered routes, and at-least-once delivery. PostgreSQL job state, leases/cursors, idempotency keys, and the Activity uniqueness constraint remain necessary because delivery can repeat. `fra1` is a supported Vercel region.

Before relying on it, verify in the Vercel dashboard that Queues is enabled/available for this project, its region is `fra1`, the production deployment is linked to the correct project, and the required Vercel OIDC/system environment token is exposed. The SDK should obtain Vercel OIDC automatically; never put tokens in a queue message. Queue messages contain a job ID only. The consumer is not a public job endpoint; do not add a public secretless trigger. Queue dispatch failure must remain non-fatal to login, with durable database state and authenticated retry/status controls.

Queues are Beta and at-least-once. Their current availability and plan/region behavior are subject to change; verify before deploying and again before enabling automatic sync. The queue does not make activity sync a login prerequisite. No queue job is launched at build or startup.

References: [Vercel Queues](https://vercel.com/docs/queues), [Queues API reference](https://vercel.com/docs/queues/api), [system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables).

## 6. Safe first deployment and rollback

This repository has not been deployed by this run. The following are manual release steps, not actions already performed:

1. Review `git diff`, run the local verification listed below, and merge/push only after a human approves the exact change set.
2. Confirm Production environment variables, database endpoint types, Vercel project/branch settings, Strava callback settings, Queues/OIDC, and backups. Do not expose values while checking.
3. Confirm the current production migration state through an approved, non-destructive status check only if needed. The user reports all eight migrations applied; this sprint does not need to connect to Neon or rerun that check.
4. Trigger the Vercel deployment manually from the approved GitHub commit. Inspect build output for generated Prisma Client and successful Next build. Build must not migrate, seed, provision, sync Strava, or call OpenAI.
5. If health checks fail, use Vercel's deployment controls to restore/promote the previous known-good deployment. Do not automatically roll back database schema or delete data. Since this change introduces no migration, application rollback should not require a database rollback.
6. Capture deployment ID, commit SHA, time, and observed result in the release record without recording secrets.

## 7. Post-deployment checks

Run these deliberately in the browser with the owner:

1. Open the HTTPS production URL and confirm the login page, canonical origin, security headers, PL/EN switch, and theme work.
2. Log in once. Verify the owner-only dashboard loads, logout ends the session, direct anonymous requests redirect/return unauthorized, and public signup remains disabled. Re-login after logout; do not expose cookies.
3. Confirm login still succeeds while Strava is disconnected/unavailable. An absent or revoked Strava connection must not block the dashboard.
4. Keep Strava OAuth disabled in Production until the policy gate in §4 is resolved. After written clarification or a reviewed redesign and webhook/data lifecycle work, perform a deliberate connection test using only `activity:read`; verify the return URL is HTTPS and exact. Do not request `activity:read_all` unless separately justified and approved.
5. Before allowing automatic sync, confirm `STRAVA_IMPORT_START_DATE` is `2026-11-12` and the reviewed design meets the agreed policy; then review the queued job outcome. No activity with a Berlin-local date before that boundary may be imported. Check deletion events and data removal. Don't send Strava-derived data to AI or include it in analytics while the current policy conflict remains unresolved.
6. Keep AI provider in mock mode. Confirm Quick Entry/Coach do not call OpenAI. Paid mode needs separate approval, limits, alerts and privacy review.
7. Inspect Vercel function/queue logs and Neon metrics for errors, connection saturation, stale jobs, 401/403/429 outcomes, and unexpected writes. Logs must not contain journal text, passwords, database URLs, OAuth codes, tokens, or keys.

## 8. Backups and recovery

Before entering beta journal data, verify Neon backup/PITR retention and restore capabilities for the current plan, record the recovery point objective (RPO) and recovery time objective (RTO), and test restoration into a separate disposable Neon branch/database. Do not test restore over production or local development. Keep the Strava encryption key backed up separately; a database backup without the matching key cannot decrypt stored Strava credentials. Document credential rotation and reconnect recovery. Backup configuration and a restore drill are not confirmed by this audit.

## 9. Production logs and troubleshooting

- **Build cannot find Prisma Client:** confirm build runs `pnpm build` and that `prisma generate` succeeds before Next compilation.
- **Database connection failures:** confirm pooled `DATABASE_URL`, TLS parameters, Neon availability, and modest pool sizing; do not disable certificate verification. Do not print connection strings.
- **Better Auth configuration error:** verify canonical `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET` presence/strength in Vercel settings without revealing values.
- **Strava callback rejected:** verify callback domain in Strava and exact `STRAVA_REDIRECT_URI`; confirm the request uses the canonical HTTPS host and the same browser session that initiated OAuth.
- **Queue not triggered:** verify Vercel Queues enablement, `experimentalTriggers` support, deployed `vercel.json`, project link, region, and system OIDC availability. A pending database job can be retried using authenticated controls; do not call the route anonymously.
- **Rate limited/reconnect required:** respect provider cooldowns and use the user-facing reconnect/manual sync workflow. Never loop retries or trigger sync repeatedly to test.

## 10. Before enabling paid OpenAI

Keep `AI_PROVIDER=mock` for first deployment. Before a separate approval to enable real OpenAI, configure a project-scoped server-only API key, set usage limits/alerts, evaluate per-owner abuse controls, explain data sent to the provider, test that logs redact prompts and output, verify no build/test/startup calls, and perform one deliberately requested low-risk live analysis. ChatGPT/Codex subscriptions do not include API billing; API usage is billed separately.

## 11. Local verification

Use the local development configuration and isolated `fitjournal_test` only. No command below should target Neon. Do not run `pnpm db:deploy` or `pnpm db:migrate` during this preparation, and do not run the seed script against Production.

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm test:db
pnpm build
git diff --check
```

## 12. Remaining manual gates

- Verify required production secrets are present in Vercel without exposing their values.
- Set/verify Strava's registered callback domain and exact production redirect URI.
- Resolve the current Strava API Policy incompatibility with persistent imports, combined analytics, and AI Coach activity input; keep Strava disabled until resolved.
- Confirm Queues Beta availability, project enablement, OIDC/system variables, and `fra1` region in Vercel.
- Confirm Neon backup retention and complete a separate-branch restore drill.
- Complete live production OAuth/login smoke tests only after an approved deploy; confirm the first sync boundary before allowing any real Strava import.
- Implement webhook/deauthorization and source deletion handling required by the applicable Strava API terms after resolving the policy gate.
- Complete real viewport/accessibility QA in production-like HTTPS at 320, 375, and 400 px plus tablet/desktop, both locales and themes.

Until these manual gates and the local verification pass, the first deployment recommendation remains **NOT READY**.
