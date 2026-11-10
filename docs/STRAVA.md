# Strava connection and activity discovery (Sprint 9A)

## Local configuration

Copy the placeholders in `.env.example` into the ignored `.env` and fill in the Strava Client ID and Client Secret from the Strava API application settings. Keep them in `.env` only; do not paste them into chat, source control, screenshots, or logs. Set the exact callback `STRAVA_REDIRECT_URI=http://localhost:3000/api/strava/callback` and register that callback with the Strava application. Generate a 32-byte encryption key with `openssl rand -base64 32`, put it in `STRAVA_ENCRYPTION_KEY`, and back it up in a password manager or other secure offline storage. Do not prefix any value with `NEXT_PUBLIC_`.

The callback is intentionally pinned to `localhost:3000`. OAuth start, callback, and Server Actions reject other Host/Origin values. This is a local single-user integration, not an authentication boundary for a public deployment.

## OAuth and token handling

The app requests only `activity:read`. This allows activities visible to Everyone and Followers. Access to Only You/private activities requires `activity:read_all`; that broader permission is not requested. OAuth state is signed using HMAC-SHA-256, stored in a five-minute Secure/HttpOnly/SameSite=Lax cookie, compared on callback, and cleared after use. The authorization code is exchanged only on the server. Browsers that support secure cookies on the localhost development origin are required for this local HTTP callback.

Access and refresh tokens are stored encrypted with AES-256-GCM and are never sent to React components. Refresh is serialized by locking the connection row in PostgreSQL; the newly returned refresh token is persisted together with the new access token and expiry. Disconnect asks Strava to revoke the refresh token and removes local credentials even if remote revocation cannot be confirmed. A lost encryption key requires reconnecting; key rotation must decrypt/re-encrypt with both old and new keys available before discarding the old key.

## Browsing activities

Open `/integrations/strava`, connect, and choose **Refresh activities**. Each explicit refresh requests one 20-item page from Strava. **Next page** requests a subsequent page. Discovery response data is not stored in PostgreSQL. It does not request GPS routes, maps, streams, or coordinates.

Strava's UTC `start_date` remains intact in the response; the UI separately formats the instant in `Europe/Berlin`. Distance is converted from metres to kilometres for display. Moving time and elapsed time are shown independently. Running pace uses moving seconds divided by distance and rounds to the nearest second per kilometre; it is omitted for missing or invalid values.

Refresh is user-triggered, one API request at a time, and rate-limit response headers are used to show cooldown feedback. A 401 asks the user to reconnect; 403 indicates unavailable permission; 429 shows a cooldown using Strava's reset headers or a conservative next-15-minute fallback. No background polling or automatic retries are implemented. Activity requests use `page`/`per_page` pagination and request 20 rows per explicit page action; see [Strava's activity reference](https://developers.strava.com/docs/reference/) and [rate-limit guide](https://developers.strava.com/docs/rate-limits/).

## Import and sync (Sprint 9B — migration awaiting review)

Import actions accept Strava activity IDs only. The server fetches each full activity again, verifies its returned athlete ID against the connected account, maps a conservative set of types (Run/TrailRun/VirtualRun/Treadmill, Tennis, WeightTraining/Crossfit), derives the Berlin journal date from the original UTC start instant, and persists through the existing journal Activity service. Distance uses Decimal metres-to-kilometres conversion; moving seconds are exact, elapsed seconds stay separate, and calories remain null. Other sports are reported as unsupported for manual entry.

**Import selected** gives a preview and confirmation. It reports per-item outcomes and can continue after individual failures. **Sync new activities** is explicit, looks back 30 days, and imports one page of at most 20 activities per action; a user can request up to three pages. It is bounded and has no background schedule. Strava IDs are unique per local owner at the database layer. A possible manual duplicate is identified only when type and Berlin day match, start times are within 10 minutes, and either distance or duration falls within the comparison tolerance; the user can skip or confirm it. No manual activity is overwritten.

Deleting an imported journal activity hides it but keeps its Strava ID as a tombstone. Later sync skips it. The user can explicitly choose **Restore deleted import**, which re-fetches and validates the same Strava record before restoring the existing journal row. Disconnecting Strava retains imported journal activities. Statistics and AI Coach read these rows through the existing journal queries; exact seconds take precedence over rounded minutes, preventing double counting.

## Webhooks and deauthorization requirements

This localhost-only sprint cannot receive Strava webhooks because Strava requires a publicly reachable callback URL and webhook validation handshake. Before a public/shared deployment, provide the Strava-required HTTPS callback endpoint, handle subscription validation, acknowledge event posts within two seconds, process athlete deauthorization (`authorized: false`) by deleting the connection and any retained Strava-derived data, and process visibility changes where applicable. A production privacy/retention review is also required. See [Strava's webhook guide](https://developers.strava.com/docs/webhooks/).

## Database migration review status

`StravaConnection` migration `prisma/migrations/20261110133000_add_strava_connection/migration.sql` has been reviewed and applied. The Sprint 9B Activity import migration below remains unapplied pending review.

## Safe first manual test

1. Keep the Sprint 9B migration unapplied until its SQL has been reviewed and approved. After approval, apply it with `pnpm db:migrate`; use `pnpm db:status` to confirm migration history. Do not reset the database.
2. Start the app at `http://localhost:3000` and open `/integrations/strava`. If already connected, keep that connection; otherwise connect and approve only the requested `activity:read` scope.
3. Choose **Refresh activities** once and select one supported activity that is not marked as imported. Choose **Import activity**, review the confirmation, and approve.
4. Confirm the card reports Imported. Open the activity's Berlin-local journal date and verify its Strava label, moving time, distance, and pace. Open `/statistics` and confirm the run contributes once to totals. The AI Coach will include it in a later explicitly requested analysis; no AI call is part of this test.
5. Attempt the same import again and confirm it is reported as already imported. For a manual duplicate warning, do not import unless you intentionally confirm it.
6. Optionally delete the imported journal activity and verify it is hidden but marked previously deleted in Strava discovery. It must not return through Sync; **Restore deleted import** is the explicit recovery path. Disconnecting Strava must retain journal activities.

No API request occurs at build, test, seed, or startup. OAuth and activity requests occur only after the explicit browser actions above.
