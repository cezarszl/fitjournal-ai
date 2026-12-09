# Portfolio demo and public-repository review

## Demo boundary

The public visitor experience is served under `/demo`, outside the authenticated `(app)` route group. The route has its own layout and React state provider. Its only data source is `src/features/demo/demo-data.ts`, a deterministic fixture factory; there are no Prisma, journal-service, owner-session, Better Auth, OpenAI, Strava API, or queue imports in the demo module. Demo forms update in-memory React state only.

The visitor starts in German; the demo offers German, Polish, and English controls. The selected language is also written to the existing locale cookie so the language remains consistent when returning to sign-in. Demo content uses a fixed November 1–30, 2026 reference period, which remains historical instead of producing future records as the calendar advances. A few meal-recording gaps are intentional and weight entries are individual dated measurements.

Each page mount creates its own fixture objects. The state lives in that tab's React tree and is not written to local storage, cookies, or any database. Navigation within `/demo` keeps edits; reset recreates the fixtures; reload or a new tab starts clean. This deliberately trades persistence across reloads for clear isolation. No demo identifier, user ID, cookie, or query parameter grants access to private routes or owner actions.

## Included sample data

- 78 meal entries over 26 of the 30 sample days, with full-quantity food nutrition values and a few missing-log days.
- 17 fictional run, tennis, and strength sessions.
- 15 actual sample weight points showing a gentle downward trend.
- Daily calorie and macro targets, a weight target, and a weekly running target.
- Six fictional library products and three reusable meal templates.
- Statistics charts computed from the fixture state, with no meal bar for days without records and no interpolated weight readings.
- A fixed AI Quick Entry example, sample Coach feedback, and one clearly marked Strava-like card. All are local simulations; no provider request is made.
- Session-local meal add/edit/delete and goal editing. Reset and reload restore the original fixture state.

All fixture content is fictional and German-first. PL/EN switches translate interface copy; example product, activity, and meal names remain German to resemble a German portfolio sample.

## Public repository audit

Gitleaks v8.30.1 was downloaded from the official release and its published SHA-256 checksum verified. Its read-only Git-history scan covered all locally available refs and found **zero findings** across 28 commits (596 unique file blobs during the earlier inventory). A separate scan of tracked and unignored working-tree files also found zero findings. No `.env` files, private keys, token files, database exports, or journal-data dumps are tracked in the current tree or were found by the historical path inventory. The tracked `.env.example` contains placeholders and local loopback database examples only.

The workspace also contains ignored, untracked `.env`, `.env.local`, and `.env.production` files. Gitleaks detected three credential-shaped patterns in `.env` (generic API-key/OpenAI-key rules), one JWT-shaped pattern in `.env.local`, and no findings in `.env.production`. Values were not printed or copied. These local files are excluded by `.gitignore`; verify privately that they are not staged before publishing. No secret was detected in available Git history, so there is no evidence here requiring history rewriting or rotation. Run hosted GitHub secret scanning on the exact final commit and rescan any new commits immediately before changing visibility.

The repository includes privileged owner CLI scripts and server-side provider code. Their presence in source does not expose a remotely callable owner-provisioning endpoint: those scripts execute only as local CLI programs. Preserve that boundary, keep private route groups behind validated owner sessions, and do not add a public feature flag that routes demo visitors into domain services.

## Dependency audit and release readiness

The initial 2026-12-09 `pnpm audit --prod` result contained eight advisories (1 critical, 5 high, 2 moderate): three `cross-spawn` advisories at 7.0.6, `effect` at 3.20.0, nested `zod` at 4.1.11, `ws` at 8.22.2, and two `minimatch` advisories at 10.2.6. They came through Prisma configuration/CLI, Vercel Queue/OIDC, and OpenAI’s optional WebSocket stack. The critical `cross-spawn` reports target Windows batch-command paths; Prisma’s affected `effect` use is in configuration tooling; the app currently calls OpenAI Responses over HTTP, not its WebSocket APIs. These paths were not dismissed: each dependency tree was updated or constrained to patched releases.

The direct `@vercel/queue` dependency was updated to 0.11.1. `pnpm.overrides` pins patched same-major `cross-spawn` 7.1.2, `effect` 3.22.1, `ws` 8.23.1, and Zod 4.6.7 for Vercel CLI config. A queue-scoped `minimatch` 11.0.10 override is necessary because Queue 0.11.1 declares a 10.x range while the advisories are fixed only in 11.x. The Queue call site uses the retained `minimatch(source, pattern)` API. No Next.js, React, Prisma, or Better Auth upgrade was made. The final `pnpm audit --prod` result is **zero advisories**; `pnpm install --frozen-lockfile --ignore-scripts` confirms the lockfile matches the manifest.

**Repository public-readiness: READY FOR OWNER REVIEW.** Gitleaks found no committed or unignored working-tree secrets, and the production dependency audit is clean. This is not a visibility change: confirm ignored local environment files remain untracked, review the final diff, and run GitHub’s hosted secret scan after pushing the reviewed commit.

**Demo deployment readiness: NOT READY.** This change is not deployed, and the project’s existing Strava policy gate in `AGENTS.md`/`docs/DEPLOYMENT.md` remains. Follow the production runbook and resolve that gate before promoting a deployment. No production environment, database, OAuth, or Queue configuration was changed for this demo.

## Portfolio screenshot guidance

No screenshots are committed. Capture future images from `/demo` only, never from the owner journal. Review images for personal information, use the fixed fictional fixtures, include desktop and narrow mobile widths, and add descriptive alt text. Do not claim a hosted demo until the reviewed code has been deployed separately.
