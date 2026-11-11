# FitJournal AI agent guidance

## Current phase

The application includes the Next.js shell, local PostgreSQL/Prisma ORM 7 database, tested business layer, daily journal, mock-first AI Quick Entry, statistics, goals, AI Coach, food library, saved meals, Strava import/sync, and single-owner Better Auth authentication. Production uses a fresh Neon database; the owner and eight migrations are already present there. Sprint 12D is production-readiness/deployment preparation only. Do not deploy, migrate, reset, seed, reprovision, or import real Strava activity without explicit user approval. See `docs/DEPLOYMENT.md` for the manual release gates.

## Project intent

Build a private, single-user nutrition and fitness journal with Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, PostgreSQL in Docker Compose, Prisma ORM, Zod, and Vitest. The MVP covers daily calendar dates, multi-item meals with nutrition for the full consumed quantity, running/tennis/gym/bodyweight activities, weight history, and CRUD. Structured strength exercises, AI input, and AI provenance are post-MVP features.

## Architecture rules for implementation

- Keep forms and future AI draft input on the same server-side Zod validation and persistence operations. AI output is an untrusted, editable draft; only explicit user approval may save it.
- Treat journal dates as date-only values, distinct from timestamps. Use the user's IANA timezone for the default day and display of event times.
- Use decimal-safe arithmetic for consumed quantities, nutrients, weight, and derived totals. Each MealItem stores nutrition for its full consumed quantity; do not multiply its saved nutrient values by quantity again. Keep saved values as snapshots and mark estimates.
- Scope every query and mutation to the local user on the server. A production or shared deployment needs authentication and access control before use.
- Use the server-only journal service for future forms and approved AI drafts. Command schemas accept no `userId`; updates replace the full submitted record. Keep integration tests on `fitjournal_test`, never the development database.
- Meal Server Actions in `src/features/meals/actions.ts` adapt UI drafts to the existing journal service. The browser supplies decimal strings and an optional local wall time; the server resolves the user's timezone and converts that time to a UTC instant. Reject nonexistent or ambiguous daylight-saving times rather than guessing.
- Activity and weight Server Actions follow the same service boundary. Optional activity values become `null`, manually entered energy is marked estimated, and running pace is derived for display with decimal arithmetic. Weight history remains user-scoped; deleting weight never deletes a `DailyLog`.
- AI Quick Entry defaults to `AI_PROVIDER=mock`. Parsing creates an editable draft in memory and never writes to the database. Approval revalidates and uses the journal service's atomic multi-entry create path. Never call the live OpenAI API without explicit user approval; see `docs/AI.md`.
- Statistics queries resolve the local user on the server and never accept a client user ID. Range endpoints use the user's IANA timezone and date-only database keys. Read paths must not create `DailyLog` rows. Keep analytics aggregation in pure feature functions, use Decimal arithmetic before chart-number conversion, and preserve null for days without recorded meals.
- Personal targets are nullable, independent decimal values with no assumed defaults. Read operations never create a goals row; blanking all targets removes only that local user's row. Targets are tracking comparisons, not recommendations.
- AI Coach analysis is triggered only by an explicit user action. Fetch journal, goals, and weekly statistics on the server, minimize and serialize the exact facts sent to the provider, validate Structured Outputs with Zod, and do not persist analyses. Mock mode is explicit and deterministic; automated tests/build/startup never call OpenAI.
- Food products and saved meal templates are scoped to the server-resolved local user. Product references use decimal values per a stated g/ml quantity. Template items and journal items are nutrient snapshots for the entire consumed amount; product edits never refresh them. Product deletion sets optional links to null while preserving those snapshots.
- Convert product nutrition only across compatible mass units (g/kg) or volume units (ml/l), using Decimal and the MealItem two-decimal nutrient precision. Do not infer piece-to-mass conversions. In AI Quick Entry, search the local library only after model parsing; never send the library to OpenAI, never replace draft values silently, and persist a product link only after explicit user selection and approval.
- Sprint 8B's additive food-library migration is committed and applied. Keep future schema changes additive and review them with the user before application. `pnpm test:db` applies pending migrations to the guarded isolated test database; never reset/truncate the development database.
- Keep routes thin and organize UI, schemas, and operations by feature. Prefer simple transactions and derived totals over caches or generic frameworks.
- Pin Prisma to the supported major-7 schema/client workflow described in `docs/DATABASE.md`, using the conventional `prisma.config.ts`, unless the user approves a revised plan after checking current release status.
- In production, resolve the domain owner only through a verified server session. The fixed local identity may be used only as a development compatibility fallback and must never be used in production.
- For release preparation, treat the production Neon database and its owner as live user data. Do not run database commands against it without an explicit approval; builds must generate the Prisma Client but never migrate or seed.
- Keep production Strava disabled until the current Strava API Policy compatibility issue documented in `docs/DEPLOYMENT.md` is resolved. In particular, do not send Strava-derived data to AI or analytics, and do not import real activities during verification.

## Working agreements

- Read `docs/MVP.md` and `docs/DATABASE.md` before implementing related work. Explain significant design changes and tradeoffs to the user.
- Check installed tools and current official compatibility before adding dependencies or changing major versions.
- Keep changes focused. Add meaningful tests for business rules and persistence risks; avoid tests that merely copy the implementation.
- Do not edit generated Prisma or shadcn/ui files by hand unless required for a concrete feature.
