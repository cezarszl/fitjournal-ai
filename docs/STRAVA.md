# Strava connection, imports, and synchronization

> **Current deployment note (2026-11-11):** Production OAuth supports the local callback and the canonical `https://fitjournal-ai.vercel.app/api/strava/callback` callback. The production callback domain must be registered in Strava and `STRAVA_REDIRECT_URI` must be set exactly per environment. The Sprint 9B Activity import and Sprint 12C durable sync migrations are part of the current eight-migration schema and have been applied to production per the deployment record. Historical “pending review” notes below are superseded by this status.

> **Production policy blocker:** The current [Strava API Policy](https://www.strava.com/legal/api_policy) (effective June 1, 2026) restricts persistent Strava data storage, prohibits Strava data/derived data in AI application operation and analytics, and requires deletion after revocation/request plus prompt reflection of source deletions. This repository currently stores imports in the journal, includes them in shared Statistics, includes them in AI Coach input, and retains imported journal rows on disconnect. These behaviors need written Strava clarification/approval or a reviewed data-flow redesign before enabling production Strava. The policy also requires disclosures/privacy/deletion-request handling not yet present. This doc describes implemented local behavior; it is not evidence of production-policy compliance.

## Local configuration

Copy the placeholders in `.env.example` into the ignored `.env` and fill in the Strava Client ID and Client Secret from the Strava API application settings. Keep them in `.env` only; do not paste them into chat, source control, screenshots, or logs. Set the exact callback `STRAVA_REDIRECT_URI=http://localhost:3000/api/strava/callback` and register that callback with the Strava application. Generate a 32-byte encryption key with `openssl rand -base64 32`, put it in `STRAVA_ENCRYPTION_KEY`, and back it up in a password manager or other secure offline storage. Do not prefix any value with `NEXT_PUBLIC_`.

The callback is pinned per environment: local development uses `http://localhost:3000/api/strava/callback`; production uses `https://fitjournal-ai.vercel.app/api/strava/callback`. OAuth start and callback accept only their canonical host/origin, not request-supplied redirect targets. OAuth start and callback require the authenticated owner. The start route returns the server-constructed Strava authorization URL as JSON to a same-origin POST; after receiving the response and state cookie, the client navigates the top-level window to the allowlisted Strava authorize endpoint. This avoids a form POST's external 303 redirect while keeping CSP `form-action 'self'`. Signed state is bound to the owner and current Better Auth session, expires after five minutes, is compared with the HttpOnly state cookie, and is consumed once. Production callback requires HTTPS. This does not replace the session authorization boundary.

## OAuth and token handling

The app requests only `activity:read`. This allows activities visible to Everyone and Followers. Access to Only You/private activities requires `activity:read_all`; that broader permission is not requested. OAuth state is signed using HMAC-SHA-256, stored in a five-minute Secure/HttpOnly/SameSite=Lax cookie, compared on callback, and cleared after use. The authorization code is exchanged only on the server. Browsers that support secure cookies on the localhost development origin are required for this local HTTP callback.

Access and refresh tokens are stored encrypted with AES-256-GCM and are never sent to React components. Refresh is serialized by locking the connection row in PostgreSQL; the newly returned refresh token is persisted together with the new access token and expiry. Disconnect asks Strava to revoke the refresh token and removes local credentials even if remote revocation cannot be confirmed. A lost encryption key requires reconnecting; key rotation must decrypt/re-encrypt with both old and new keys available before discarding the old key.

## Browsing activities

Open `/integrations/strava`, connect, and choose **Refresh activities**. Each explicit refresh requests one 20-item page from Strava. **Next page** requests a subsequent page. Discovery response data is not stored in PostgreSQL. It does not request GPS routes, maps, streams, or coordinates.

Strava's UTC `start_date` remains intact in the response; the UI separately formats the instant in `Europe/Berlin`. Distance is converted from metres to kilometres for display. Moving time and elapsed time are shown independently. Running pace uses moving seconds divided by distance and rounds to the nearest second per kilometre; it is omitted for missing or invalid values.

Refresh is user-triggered, one API request at a time, and rate-limit response headers are used to show cooldown feedback. A 401 asks the user to reconnect; 403 indicates unavailable permission; 429 shows a cooldown using Strava's reset headers or a conservative next-15-minute fallback. No background polling or automatic retries are implemented. Activity requests use `page`/`per_page` pagination and request 20 rows per explicit page action; see [Strava's activity reference](https://developers.strava.com/docs/reference/) and [rate-limit guide](https://developers.strava.com/docs/rate-limits/).

## Import and sync (Sprint 9B)

Import actions accept Strava activity IDs only. The server fetches each full activity again, verifies its returned athlete ID against the connected account, maps a conservative set of types (Run/TrailRun/VirtualRun/Treadmill, Tennis, WeightTraining/Crossfit), derives the Berlin journal date from the original UTC start instant, and persists through the existing journal Activity service. Distance uses Decimal metres-to-kilometres conversion; moving seconds are exact, elapsed seconds stay separate, and calories remain null. Other sports are reported as unsupported for manual entry.

**Import selected** gives a preview and confirmation. It reports per-item outcomes and can continue after individual failures. **Sync new activities** is explicit, looks back 30 days, and imports one page of at most 20 activities per action; a user can request up to three pages. It is bounded and has no background schedule. Strava IDs are unique per local owner at the database layer. A possible manual duplicate is identified only when type and Berlin day match, start times are within 10 minutes, and either distance or duration falls within the comparison tolerance; the user can skip or confirm it. No manual activity is overwritten.

Deleting an imported journal activity hides it but keeps its Strava ID as a tombstone. Later sync skips it. The user can explicitly choose **Restore deleted import**, which re-fetches and validates the same Strava record before restoring the existing journal row. Disconnecting Strava retains imported journal activities. Statistics and AI Coach read these rows through the existing journal queries; exact seconds take precedence over rounded minutes, preventing double counting.

## Automatic post-login sync (Sprint 12C)

`STRAVA_IMPORT_START_DATE` is a strict `YYYY-MM-DD` calendar date and defaults to `2026-11-12`. The boundary is evaluated against the activity's Europe/Berlin journal date before the existing import service is called. Strava list requests also use an `after` filter at Berlin midnight (one second before because Strava's filter is exclusive), but that provider filter is only an optimization; the server-side date check is authoritative. An activity at Berlin midnight on the configured date is eligible; an activity one second before is not.

Only Better Auth's successful `/sign-in/email` after-hook schedules work, and only when it contains a newly created session for the existing owner and a Strava connection exists. Failed sign-ins, session reads, route renders, and ordinary page refreshes do not create jobs. The hook persists/dispatches the job but does not wait for activity retrieval or imports. Queue failure is caught so it cannot fail login; the durable job remains visible and can be retried from the app.

`StravaSyncState.lastCompletedThrough` is a successful scan checkpoint. The first scan begins at the configured start date. Later scans begin at the checkpoint minus a 30-day overlap, clipped to the configured start date, and end at the new login time. This catches all activities since the previous completed scan even after a longer absence and rechecks delayed uploads within the overlap. Failed item/pages do not advance the checkpoint. Each Vercel queue invocation loads its owner and cursor from PostgreSQL, imports at most two activity details, persists its page/item cursor, and queues a continuation. A completed scan marks the checkpoint; unique Strava IDs, retained deletion tombstones, and the existing manual-duplicate check make redelivery idempotent. Possible manual duplicate IDs (up to 100 per job) appear in the status strip; the Strava page can re-fetch them for explicit review and use the existing confirmation-before-import flow. Unsupported sports are counted and skipped, never auto-confirmed. The queue payload contains only a sync job ID; no token or activity data is sent in it.

The worker uses the existing token-refresh lock and existing journal import service. It re-fetches each full activity, checks the athlete ID, preserves the source timestamp, exact moving/elapsed seconds and distance, derives the Berlin journal date, and leaves calories null. Strava 401/403 changes the job to reconnect-required. 429 and successful rate-limit headers delay continuation. Statistics and AI Coach continue to read the shared Activity table. The worker revalidates `/integrations/strava`, journal and statistics routes after each invocation; an open browser refreshes visible data when the bounded pending-status check observes completion.

### Vercel queue operation

The implementation uses the official `@vercel/queue` push consumer configured in `vercel.json`. Vercel makes a queue-triggered route private to its queue infrastructure. Queues are currently in Beta on all plans and provide at-least-once delivery, so the database cursor and Activity unique constraint remain authoritative. Verify current availability and billing before production. `STRAVA_SYNC_QUEUE_REGION` selects the queue's region (default `fra1`); align it with the production region chosen near Neon. Configure/link the Vercel project and use `vercel dev` with its local queue credentials to exercise push processing; plain `next dev` does not create a Vercel queue subscription. A request accepted into PostgreSQL is distinct from a completed sync. If queue dispatch fails, use the authenticated retry control or a later successful login. Do not expose the queue callback as a public job API.

Each worker invocation is capped at two detailed activities (plus one page-list request), uses a 60-second function limit, and continues through queue messages rather than requiring a long-lived worker or Hobby cron. Strava documents default non-upload limits of 100 requests per 15 minutes and 1,000 per day; the consumer reads returned rate-limit headers and handles 429 cooldowns. A 30-day overlap covers ordinary delayed uploads; uploads arriving more than 30 days after the prior successful scan and whose start dates precede that overlap require an explicit full catch-up (a future enhancement could use Strava webhooks or a bounded periodic deep scan).

### Sprint 12C migration status

`prisma/migrations/20261111143000_strava_sync_jobs/migration.sql` creates only `StravaSyncState`, `StravaSyncJob` and their two enum types, foreign keys and indexes. It does not alter existing users, connections, activities, meals, weights, or imported tombstones. This migration is included in the eight migrations reported applied to production. Never rerun a migration manually; use `pnpm db:status` only against a database whose URL has first been verified safe.

## Webhooks and deauthorization requirements

The app does not implement Strava webhooks. Before beta, confirm the current API Agreement and webhook requirements; in particular, provide a publicly reachable HTTPS callback and validation handshake if required for the selected use, acknowledge event posts within two seconds, and process athlete deauthorization (`authorized: false`) and visibility/deletion changes according to the current policy. A production privacy/retention review is still required. See [Strava's webhook guide](https://developers.strava.com/docs/webhooks/).

## Database migration review status

`StravaConnection`, Activity import, owner authentication, rate-limit epoch, and durable sync migrations are applied in the current local/production schema history as reported by the owner. Confirm a target database before running any migration command.

## Safe first manual test

1. Confirm the application is pointed at the intended database before any operation. Do not apply migrations as part of this manual OAuth test.
2. Start the app at `http://localhost:3000` and open `/integrations/strava`. If already connected, keep that connection; otherwise connect and approve only the requested `activity:read` scope.
3. Choose **Refresh activities** once and select one supported activity that is not marked as imported. Choose **Import activity**, review the confirmation, and approve.
4. Confirm the card reports Imported. Open the activity's Berlin-local journal date and verify its Strava label, moving time, distance, and pace. Open `/statistics` and confirm the run contributes once to totals. The AI Coach will include it in a later explicitly requested analysis; no AI call is part of this test.
5. Attempt the same import again and confirm it is reported as already imported. For a manual duplicate warning, do not import unless you intentionally confirm it.
6. Optionally delete the imported journal activity and verify it is hidden but marked previously deleted in Strava discovery. It must not return through Sync; **Restore deleted import** is the explicit recovery path. Disconnecting Strava must retain journal activities.

No API request occurs at build, test, seed, or startup. OAuth and activity requests occur only after the explicit browser actions above.
