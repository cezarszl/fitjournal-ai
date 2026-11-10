# Strava connection and activity discovery (Sprint 9A)

## Local configuration

Copy the placeholders in `.env.example` into the ignored `.env` and fill in the Strava Client ID and Client Secret from the Strava API application settings. Keep them in `.env` only; do not paste them into chat, source control, screenshots, or logs. Set the exact callback `STRAVA_REDIRECT_URI=http://localhost:3000/api/strava/callback` and register that callback with the Strava application. Generate a 32-byte encryption key with `openssl rand -base64 32`, put it in `STRAVA_ENCRYPTION_KEY`, and back it up in a password manager or other secure offline storage. Do not prefix any value with `NEXT_PUBLIC_`.

The callback is intentionally pinned to `localhost:3000`. OAuth start, callback, and Server Actions reject other Host/Origin values. This is a local single-user integration, not an authentication boundary for a public deployment.

## OAuth and token handling

The app requests only `activity:read`. This allows activities visible to Everyone and Followers. Access to Only You/private activities requires `activity:read_all`; that broader permission is not requested. OAuth state is signed using HMAC-SHA-256, stored in a five-minute Secure/HttpOnly/SameSite=Lax cookie, compared on callback, and cleared after use. The authorization code is exchanged only on the server. Browsers that support secure cookies on the localhost development origin are required for this local HTTP callback.

Access and refresh tokens are stored encrypted with AES-256-GCM and are never sent to React components. Refresh is serialized by locking the connection row in PostgreSQL; the newly returned refresh token is persisted together with the new access token and expiry. Disconnect asks Strava to revoke the refresh token and removes local credentials even if remote revocation cannot be confirmed. A lost encryption key requires reconnecting; key rotation must decrypt/re-encrypt with both old and new keys available before discarding the old key.

## Browsing activities

Open `/integrations/strava`, connect, and choose **Refresh activities**. Each explicit refresh requests one 20-item page from Strava. **Next page** requests a subsequent page. Response data exists only in the request/browser memory and is not stored in PostgreSQL. The page does not import, create, or update `Activity` or `DailyLog` rows. It does not request GPS routes, maps, streams, or coordinates.

Strava's UTC `start_date` remains intact in the response; the UI separately formats the instant in `Europe/Berlin`. Distance is converted from metres to kilometres for display. Moving time and elapsed time are shown independently. Running pace uses moving seconds divided by distance and rounds to the nearest second per kilometre; it is omitted for missing or invalid values.

Refresh is user-triggered, one API request at a time, and rate-limit response headers are used to show cooldown feedback. A 401 asks the user to reconnect; 403 indicates unavailable permission; 429 shows a cooldown using Strava's reset headers or a conservative next-15-minute fallback. No background polling or automatic retries are implemented. Activity requests use `page`/`per_page` pagination and request 20 rows per explicit page action; see [Strava's activity reference](https://developers.strava.com/docs/reference/) and [rate-limit guide](https://developers.strava.com/docs/rate-limits/).

## Webhooks and deauthorization requirements

This localhost-only sprint cannot receive Strava webhooks because Strava requires a publicly reachable callback URL and webhook validation handshake. Before a public/shared deployment, provide the Strava-required HTTPS callback endpoint, handle subscription validation, acknowledge event posts within two seconds, process athlete deauthorization (`authorized: false`) by deleting the connection and any retained Strava-derived data, and process visibility changes where applicable. A production privacy/retention review is also required. See [Strava's webhook guide](https://developers.strava.com/docs/webhooks/).

## Database migration review status

`StravaConnection` and its SQL are proposed in `docs/DATABASE.md` and `prisma/migrations/20261110133000_add_strava_connection/migration.sql`. The migration has not been applied. Review the SQL before the first `pnpm db:migrate` or `pnpm test:db` run after this change.

## Safe first manual test

1. Put real Strava credentials and a generated encryption key only in the ignored `.env`; do not share them.
2. Review and approve the proposed migration, then apply it with `pnpm db:migrate` and regenerate if requested.
3. Start the app at `http://localhost:3000` and open `/integrations/strava`.
4. Choose **Connect Strava account**, inspect the requested `activity:read` permission on Strava, and approve.
5. Return to FitJournal and confirm connected status and granted scopes. Choose **Refresh activities** once and inspect the recent activity cards, page and cooldown feedback.
6. Open the daily journal and confirm no Strava activity or DailyLog was created. Choose **Disconnect Strava**, confirm the prompt, and verify the connection is removed.

No API request occurs at build, test, seed, or startup. OAuth and activity requests occur only after the explicit browser actions above.
