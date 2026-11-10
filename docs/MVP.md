# FitJournal AI — MVP plan

## Goal and scope

A private, single-user journal for meals, activity, and body weight. The user chooses a calendar date, records meals with multiple items and nutrition for each item's full consumed quantity, logs running/tennis/gym/bodyweight activity, and views or edits past entries. Daily totals are derived from saved items, not stored separately.

The MVP uses manual forms. Natural-language input is a later phase: it produces a structured, editable draft and requires explicit user approval before the same save operation used by the forms. No OpenAI call or automatic persistence is part of the MVP.

## Architecture decisions and tradeoffs

| Concern | Decision | Reason / cost |
| --- | --- | --- |
| Write path | Forms and future AI drafts use the same Zod command schemas and server-side save functions. | Prevents divergent validation. Requires a small application layer rather than writing to Prisma from components. |
| AI approval | Parse AI output into an untrusted draft; validate it, show it in the form, and persist only after a separate user submit action. | A generated entry may be wrong. Never treat model output as an authorized write. |
| Day ownership | `DailyLog` owns meals and activities; `WeightEntry` belongs directly to `User`. | Weight can be recorded independently of food or exercise. A weight entry need not create an empty journal day. |
| Nutrition | Save consumed quantity and unit, plus nutrient totals for that full quantity, as item snapshots. Sum item nutrients on read. | Entry is simpler and past records stay stable if an estimate changes. Quantity is descriptive; changing it requires changing the nutrient values too. |
| Single user | Keep a `User` row and scope every query to its ID; provision one local user in setup. | Preserves a clean ownership model without building authentication now. Deployment beyond a private local environment requires access control first. |
| CRUD | Use server actions or route handlers as thin adapters, with shared feature functions underneath. | Fits App Router without creating a second API tier. Choose one transport per operation during implementation. |

### Problems to avoid

1. A calendar day is not a timestamp. Converting `2026-11-09` through the server's timezone can move entries to the wrong day. Store a date-only journal key and validate the `YYYY-MM-DD` input.
2. Floating-point arithmetic can drift for quantities and nutrients. Use decimal strings at the boundary and exact decimal arithmetic in the application and database. Do not multiply an item's stored nutrients by its quantity again.
3. Meals, activities, and weight have different rules. Keep their Zod schemas and feature operations separate, even though they share date parsing and persistence conventions.
4. A one-row `DailyLog` per user/date needs a database uniqueness constraint; a form check alone is vulnerable to duplicate submissions.
5. Client validation is for feedback. All writes also need server validation, user scoping, and an explicit save step.
6. Avoid a generic entry table, external food database, AI queue, event bus, and cached daily totals until a concrete use case needs them. The personal food library stores only products the local user enters. Personal targets are simple nullable values and do not form a recommendation engine.

## After the MVP

- Structured strength exercises (exercise name, sets, reps, load, and progression) may extend gym/bodyweight activity logs when users need that detail.
- AI input may create editable structured drafts through the shared validation path. Record AI provenance (such as input text, model/version, and user edits) only when that feature is designed, with an explicit retention decision; the MVP schema has no provenance fields.

## User flows

1. Open a date and see its meals, activities, weight (if present), and derived daily nutrition totals.
2. Create, edit, or delete a meal and its items together; show calculated totals before saving.
3. Create, edit, or delete an activity with type, optional duration/distance/energy, and notes.
4. Create, edit, or delete one weight measurement for a date; show weight history ordered by date.
5. Later: enter natural language, inspect and edit the draft, then explicitly save it through the same write path.
6. Configure optional personal targets and request a one-off daily or seven-day AI review. The review is educational, uses only persisted data, and is not stored.

## Suggested feature-oriented structure (after approval)

```text
src/
  app/
    (journal)/journal/[date]/page.tsx     # date route and composition
    (journal)/weight/page.tsx             # history route
    layout.tsx
  components/ui/                           # shadcn/ui generated primitives
  features/
    journal/                               # date navigation, day query, summary
    meals/                                 # meal form, schema, actions, repository
    activities/                            # activity form, schema, actions, repository
    weight/                                # weight form, schema, actions, repository
    draft/                                 # later AI draft mapping and approval UI
  lib/
    db/                                    # Prisma client, server only
    dates/                                 # calendar date and timezone helpers
    nutrition/                             # decimal totals and formatting
  generated/prisma/                        # generated client, not hand-edited
prisma/schema.prisma
prisma/migrations/
prisma.config.ts
compose.yaml
```

`app` handles routes and rendering; each feature owns its UI, validation, and server operations. Shared helpers are limited to actual cross-feature rules. Generated shadcn components live in `components/ui` and are imported by feature forms.

## Tooling and version decision (checked 2026-11-09)

At planning time the repository had no package manifest, lockfile, schema, or app. Installed locally: Node 22.14.0, npm 11.21.2, pnpm 10.6.1, Docker 29.9.3, Docker Compose 5.7.0, PostgreSQL client 18.6; Yarn is absent. Docker server and a PostgreSQL container were not checked. Sprint 1 uses **pnpm** as the single package manager and adds a lockfile. The build script uses Next.js's supported Webpack mode because this execution environment blocks Turbopack's local port binding during CSS processing.

Next.js requires Node 20.9+; Prisma ORM 7 requires Node `^22.12.0` on the 22 line; current Vitest requires Node 22.12+. The installed Node version clears those floors. Use TypeScript 5.4+ for Prisma 7. **Pin `prisma` and `@prisma/client` to major 7** and use the Prisma 7 CLI/docs: as checked, unqualified `prisma@latest` resolves to Prisma 8 release candidates with a different API and a Node 22.18+ requirement. Use a matching Prisma 7 `@prisma/adapter-pg` with PostgreSQL. Recheck package release status at implementation time before choosing exact versions.

Sources: [Next.js installation](https://nextjs.org/docs/app/getting-started/installation), [Prisma 7 requirements](https://www.prisma.io/docs/orm/v7/reference/system-requirements), [Prisma release status](https://www.prisma.io/docs/orm/release-status), [Vitest guide](https://vitest.dev/guide/), [shadcn/ui Next.js setup](https://ui.shadcn.com/docs/installation/next).

## First five development tasks (implementation checklist)

- [x] **1. Set up the app and local tools (Sprint 1).** Scaffold Next.js App Router with TypeScript, Tailwind, and pnpm. Add basic linting, Vitest, a minimal title homepage, useful scripts, and `.env.example`; verify typecheck, lint, tests, and build. Defer shadcn/ui until a screen needs its components. Confirm Node and selected package versions match documented requirements.
- [x] **2. Set up PostgreSQL and Prisma 7 (Sprint 2).** Add Compose, Prisma schema from `docs/DATABASE.md`, Prisma 7 config and adapter, migration, and a local single-user seed. Verify a fresh database can migrate and connect.
- [x] **3. Build the shared save boundary (Sprint 3).** Implement calendar-date parsing, exact decimal helpers, Zod command schemas, user-scoped server operations, and meaningful unit and isolated-database tests. Keep forms and future AI drafts on these operations.
- [x] **4. Build the daily journal and meal UI (Sprint 4).** Add date navigation, day view, and a meal form with multiple items using the existing server service. Verify UI edits/deletes and displayed derived totals.
- [x] **5. Build activity and weight UI (Sprint 5).** Add forms for the four activity types and one weight entry per date, plus recent weight history, using the existing server service. Verify user/date behavior through the UI.

## Current boundary

Sprint 8A adds `/goals` backed by an optional `UserGoals` row per user, with independently nullable decimal targets and no defaults. Its migration is applied. Journal comparisons distinguish missing food records from recorded zero intake. The daily and weekly AI Coach uses server-fetched journal/statistics data only after an explicit Analyze action; feedback is validated and ephemeral. Sprint 8B adds a personal product library and reusable meal snapshots; its additive migration is applied. Product references state whether nutrition came from a user-entered label or an estimate. Product changes never rewrite past meal or template values, and deleting a product clears only optional links. Template insertion previews editable snapshot values before calling the journal service. Sprint 8C extends AI Quick Entry: normalized whole-name candidates are shown after parsing, and users may explicitly select products, save eligible estimates, and opt in to a meal template in the same approval transaction. The food library is never sent to the provider. Authentication remains future work. The homepage redirects to today's date in the configured user timezone; opening an empty date does not create a `DailyLog`.

The meal form keeps quantities and nutrient totals as decimal strings and uses `decimal.js` for browser-side live sums. Saved nutrient values cover the full consumed quantity; changing a quantity does not automatically recalculate the nutrients. An optional eating time is interpreted in the user's configured IANA timezone on the server. Times skipped or repeated by daylight-saving transitions require correction rather than an implicit timezone guess. The UI uses a small set of shadcn/ui controls and system light/dark colors.

Activity forms support running, tennis, gym, and bodyweight. Distance is shown for running; optional duration, distance, and estimated energy stay `null` when omitted. Manually entered calories burned are explicitly marked estimates. Running pace is derived as nearest-second `mm:ss` per kilometre from positive duration and distance; it is never stored. The selected day's weight is editable, and the journal shows eight recent weights by date. The existing unique user/date database constraint enforces one weight entry per day. No Sprint 5 schema change or migration was needed.
