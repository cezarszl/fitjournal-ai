# FitJournal AI — initial data model

## Relationship map

```text
User 1 ── * DailyLog 1 ── * Meal 1 ── * MealItem
                  └────── * Activity
User 1 ── * WeightEntry
User 1 ── 0..1 UserGoals
User 1 ── * FoodProduct
User 1 ── * MealTemplate 1 ── * MealTemplateItem
FoodProduct 1 ── * MealTemplateItem (optional)
FoodProduct 1 ── * MealItem (optional snapshot reference)
```

One `DailyLog` exists per user and calendar date at most. It may be created when the first meal or activity is saved. `WeightEntry` is separate, so weight history does not depend on a daily log. The schema below is implemented in `prisma/schema.prisma`, with an initial migration in `prisma/migrations/`.

## Implemented `prisma/schema.prisma` for Prisma ORM 7

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

enum ActivityType {
  RUN
  TENNIS
  GYM
  BODYWEIGHT
}

model User {
  id            String        @id @default(cuid())
  timeZone      String        @default("Europe/Berlin")
  createdAt     DateTime      @default(now()) @db.Timestamptz(3)
  dailyLogs     DailyLog[]
  weightEntries WeightEntry[]
  goals         UserGoals?
}

model UserGoals {
  userId                  String   @id
  dailyCalories           Decimal? @db.Decimal(10, 2)
  dailyProteinG           Decimal? @db.Decimal(10, 2)
  dailyCarbsG             Decimal? @db.Decimal(10, 2)
  dailyFatG                Decimal? @db.Decimal(10, 2)
  targetWeightKg           Decimal? @db.Decimal(6, 2)
  weeklyRunningDistanceKm  Decimal? @db.Decimal(10, 3)
  createdAt                DateTime @default(now()) @db.Timestamptz(3)
  updatedAt                DateTime @updatedAt @db.Timestamptz(3)
  user                     User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model DailyLog {
  id        String     @id @default(cuid())
  userId    String
  date      DateTime   @db.Date
  createdAt DateTime   @default(now()) @db.Timestamptz(3)
  user      User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  meals     Meal[]
  activities Activity[]

  @@unique([userId, date])
}

model Meal {
  id         String     @id @default(cuid())
  dailyLogId String
  name       String
  eatenAt    DateTime?  @db.Timestamptz(3)
  notes      String?
  createdAt  DateTime   @default(now()) @db.Timestamptz(3)
  updatedAt  DateTime   @updatedAt @db.Timestamptz(3)
  dailyLog   DailyLog   @relation(fields: [dailyLogId], references: [id], onDelete: Cascade)
  items      MealItem[]

  @@index([dailyLogId])
}

model MealItem {
  id                 String   @id @default(cuid())
  mealId             String
  name               String
  quantity           Decimal  @db.Decimal(10, 3)
  unit               String   // e.g. g, ml, slice, serving
  calories           Decimal  @db.Decimal(10, 2)
  proteinG           Decimal  @db.Decimal(10, 2)
  carbsG             Decimal  @db.Decimal(10, 2)
  fatG               Decimal  @db.Decimal(10, 2)
  isEstimate         Boolean  @default(false)
  meal               Meal     @relation(fields: [mealId], references: [id], onDelete: Cascade)

  @@index([mealId])
}

model Activity {
  id                String       @id @default(cuid())
  dailyLogId        String
  type              ActivityType
  startedAt         DateTime?    @db.Timestamptz(3)
  durationMinutes   Int?
  distanceKm        Decimal?     @db.Decimal(10, 3)
  caloriesBurned    Decimal?     @db.Decimal(10, 2)
  energyIsEstimate  Boolean      @default(false)
  notes             String?
  createdAt         DateTime     @default(now()) @db.Timestamptz(3)
  updatedAt         DateTime     @updatedAt @db.Timestamptz(3)
  dailyLog          DailyLog     @relation(fields: [dailyLogId], references: [id], onDelete: Cascade)

  @@index([dailyLogId])
}

model WeightEntry {
  id        String   @id @default(cuid())
  userId    String
  date      DateTime @db.Date
  weightKg  Decimal  @db.Decimal(6, 2)
  notes     String?
  createdAt DateTime @default(now()) @db.Timestamptz(3)
  updatedAt DateTime @updatedAt @db.Timestamptz(3)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, date])
}
```

`DailyLog` has no free-text notes initially; add them when the journal UI has a concrete use for them. Meal items are snapshots, not references to a food catalog. Activity fields are intentionally optional because a gym session may have duration but no distance. The four requested types are represented by one enum; structured strength exercises (sets, reps, load) are post-MVP. AI provenance is also post-MVP and is absent from this schema.

`UserGoals` is an additive, one-row-per-user table. Every target is nullable and independently editable; no values are seeded or assumed. Nutrition goals need not arithmetically match each other or calories. Targets are personal tracking comparisons, not prescribed recommendations. The foreign key cascades when its owning user is removed. The Sprint 8A migration is `prisma/migrations/20261110082028_add_user_goals/migration.sql`; review it before applying it. It only creates this table and its user foreign key and does not alter or backfill existing tables.

## Date and timezone contract

- `DailyLog.date` and `WeightEntry.date` are PostgreSQL `date` values via `@db.Date`. Transport them as validated `YYYY-MM-DD` strings. At the Prisma boundary, convert to a UTC-midnight `Date` only as the library's carrier for the date; do not treat that value as an event instant or render it in local time.
- `User.timeZone` is an IANA zone such as `Europe/Berlin`. The date picker uses the user's zone for its default day. A chosen journal date stays as entered if the user later changes zones; historical entries are not moved.
- `eatenAt`, `startedAt`, and audit timestamps are real instants (`timestamptz`). Save UTC instants and render in the user's zone. These optional times never determine the owning journal date automatically; the form supplies the date explicitly. If a supplied time and chosen date disagree in the user's zone, show an error or ask the user to correct the date.
- Database/session/server timezone should not determine a journal date. Day range queries use `date` equality, not timestamp ranges.

## Decimal quantities and nutrition estimates

- Keep input quantities and nutrient values as decimal strings through Zod parsing; convert to Prisma `Decimal` at the persistence boundary. Do not calculate with JavaScript binary floats. Sum saved item values with decimal arithmetic, then round only for display.
- **Contract:** `quantity` and `unit` describe the *full amount consumed* (for example, `150 g` or `2 slices`). `calories`, `proteinG`, `carbsG`, and `fatG` are totals for that same full amount, not per-unit or per-portion values. A meal or day total is the sum of its item totals. Never multiply stored nutrients by `quantity` again. Require positive quantity and nonnegative nutrients. If quantity changes, the form must ask for or recalculate all nutrient totals before saving; the database does not infer a conversion.
- `calories` is stored explicitly, since food-label calories do not always equal `4 × protein + 4 × carbs + 9 × fat` after rounding or fiber rules. Never silently derive or overwrite it from macros.
- `isEstimate` records that the nutrition numbers are approximate. A later AI draft should default to estimated and require user review. Persist the values the user approves; editing an item does not silently refresh earlier records. `energyIsEstimate` applies the same rule to activity calories.
- Missing activity energy is `null`, not zero. Intake and activity energy should be presented separately; an optional net figure must clearly say how it was calculated.

## Integrity and write rules

- Every read and mutation is scoped to the local user's ID on the server. The browser must not supply a trusted `userId`.
- `@@unique([userId, date])` makes one daily log and one weight entry per day per user. Use an upsert or handle unique conflicts when two writes create the same day concurrently.
- Create or edit a meal and its items in one transaction. Deleting a meal deletes its items. Deleting a daily log deletes its meals and activities, so expose that operation only if the UI clearly explains its effect. Deleting a weight entry affects no daily log.
- Zod enforces required names, sensible lengths/ranges, positive portions/weight, nonnegative nutrients and activity values, and valid date strings. Prisma/PostgreSQL provide types, foreign keys, and uniqueness. If stricter database checks become necessary, add them in a migration; Zod alone cannot protect writes made outside the app.
- Derived totals are queried/calculated from items. No cached total columns are needed for a single-user MVP.

## Prisma 7 setup note

Prisma 7 keeps the connection URL in the conventional `prisma.config.ts`, while the schema declares only `provider = "postgresql"`. The runtime client uses the PostgreSQL driver adapter. The CLI, client, and adapter are pinned to **7.10.1**; do not use unqualified `prisma@latest` while it points to the Prisma 8 release-candidate line. `prisma migrate dev` records schema changes as SQL in `prisma/migrations/`; `prisma generate` writes the ignored client into `src/generated/prisma/`. The seed runs explicitly with `prisma db seed`, separate from migration. See [Prisma 7 PostgreSQL setup](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/postgresql), [Prisma 7 schema reference](https://www.prisma.io/docs/orm/v7/reference/prisma-schema-reference), [Prisma 7 configuration](https://www.prisma.io/docs/orm/v7/reference/prisma-config-reference), and [Prisma 7 seeding](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/seeding).

## Local database workflow

1. Copy `.env.example` to `.env`. The example values are only for local development; `.env` is ignored by Git. Keep the `DATABASE_URL` user, password, and database name in sync with the `POSTGRES_*` values.
2. Run `pnpm db:up`. Compose starts `postgres:17.10`, binds only `127.0.0.1:5433`, waits for the healthcheck, and persists data in the `fitjournal-ai_postgres_data` named volume.
3. Run `pnpm db:migrate` to apply committed migrations, then `pnpm db:generate` to create the typed client. Use `pnpm db:migrate --name descriptive_change` when intentionally creating a new development migration. Do not accept a reset prompt without reviewing its effect on data.
4. Run `pnpm db:seed` for the fixed local example: one user, one day, one meal with two food items, one run, and one weight entry. The seed uses stable IDs and upserts; rerunning it preserves edits and does not duplicate those sample rows.
5. `pnpm db:status` checks migration history; `pnpm db:studio` opens Prisma Studio. `pnpm db:down` stops the Compose service and network but keeps the named volume. No script removes data or volumes.

The local user is a seed record, not authentication. Do not expose this database to a shared or public deployment without access control. `src/lib/db/prisma.ts` is a server-only, reusable client; it requires `DATABASE_URL` on the server and uses a singleton in development to avoid extra connections during hot reload.

## Food library and reusable meal snapshots (Sprint 8B)

The Sprint 8B schema is implemented in `prisma/schema.prisma`; migration `prisma/migrations/20261110101500_food_library_and_meal_templates/migration.sql` is committed and applied. It adds the enums `FoodReferenceUnit (G, ML)` and `NutritionSource (USER_LABEL, ESTIMATE)`, user-owned `FoodProduct` and `MealTemplate` rows, and `MealTemplateItem` snapshots. A food reference stores `referenceQuantity` and `referenceUnit` plus nutrient totals for exactly that reference amount. Both grams and millilitres are supported. Every nutrition amount and quantity uses Prisma Decimal.

The migration also adds nullable `foodProductId` and `nutritionSource` columns to existing `MealItem` records. Existing rows remain unchanged and have null values. A linked MealItem keeps its own quantity, unit, nutrient totals, estimate flag, and source snapshot. Deleting or editing a product never recalculates historical meals. Product links from MealItem and MealTemplateItem use `ON DELETE SET NULL`; their copied snapshots remain. Deleting a template cascades to its own template items, while deleting the owning user cascades to that user's products and templates. No existing table is dropped, truncated, or backfilled.

`FoodProduct` is owner-scoped and indexed by `(userId, name)`. `MealTemplate` is owner-scoped; its items snapshot ingredient name, consumed quantity/unit, full-quantity nutrient values, estimate status, and source, with an optional link to the originating product. The server checks that linked products belong to the same resolved local user. Browser commands contain no trusted `userId`.

Product nutrition scales from its stated reference to a consumed amount with `decimal.js`, then rounds each nutrient to two decimal places using `ROUND_HALF_UP` to match `MealItem`'s `DECIMAL(10,2)`. Only g↔kg and ml↔l are compatible conversions. Pieces and servings cannot be converted to mass or volume without an explicit conversion factor, which this sprint does not model. Saved MealItem nutrients are already totals for the entire consumed quantity and are never scaled again when a meal or template is replayed.

The food and template migration has been reviewed, committed, and applied. `pnpm test:db` automatically applies any future pending migrations to the isolated `fitjournal_test` database; it does not reset or truncate it. Generated-client creation and schema validation do not apply migrations.

## Strava connection (Sprint 9A — reviewed and applied)

The proposed `StravaConnection` model is one-to-one with `User` and stores the remote athlete ID, granted OAuth scopes, access-token expiry, and authenticated-encryption envelopes for the access and refresh tokens. Token columns are `TEXT`; plaintext tokens never enter client props. AES-256-GCM uses a random nonce per value and a 32-byte base64 key held only as `STRAVA_ENCRYPTION_KEY` in the ignored local `.env`. The proposed SQL creates one new table, one unique index on `userId`, one lookup index on `athleteId`, and a cascading foreign key to `User`. It does not alter or backfill existing tables or journal records.

Migration `prisma/migrations/20261110133000_add_strava_connection/migration.sql` was reviewed and applied during Sprint 9A. The remaining migration gate in this document applies to the Sprint 9B Activity extension below.

Back up the encryption key separately from the database. If the key is lost, stored tokens cannot be recovered; disconnect/reconnect is required. For rotation, retain the old key securely, decrypt and re-encrypt each envelope with a new key in a reviewed one-off operation, verify the connection, then remove the old key. Never commit either key or include it in logs.

## Strava activity import proposal (Sprint 9B — awaiting review)

Sprint 9B extends the existing `Activity` table. The proposed additive migration adds `ActivitySource (MANUAL, STRAVA)`, an owner `userId` backfilled from each activity's existing `DailyLog`, nullable external Strava ID and source metadata, exact moving/elapsed seconds, optional elevation, and `deletedAt`. Existing activities receive `source=MANUAL`; no activity is removed or rewritten beyond the ownership backfill. A unique `(userId, externalActivityId)` index provides race-safe deduplication; PostgreSQL permits multiple null external IDs for manual records. A user foreign key and owner/start index support scoped reads. `durationSeconds` is canonical when present; statistics use it once and fall back to `durationMinutes * 60` for legacy/manual rows.

Imported deletion is a soft delete: the row and unique Strava ID remain as a tombstone, while journal/statistics/coach reads exclude it. Sync reports it as previously deleted and never silently recreates it. A deliberate **Restore deleted import** re-fetches and validates the Strava activity, then clears the tombstone on the same row. Manual Activity deletion remains a hard delete. The proposed migration `prisma/migrations/20261110153000_strava_activity_import/migration.sql` is **not applied**. Review it before `pnpm db:migrate` or `pnpm test:db`.

## Business layer and test database (Sprint 3)

- `src/features/journal/server.ts` exports the server-only `journal` service. It resolves the fixed local user on the server. Callers submit command data without `userId`; strict Zod schemas reject extra fields. The testable service implementation accepts a trusted resolver dependency so tests can prove ownership enforcement.
- Meal, activity, and weight create/update commands use validated `YYYY-MM-DD` dates and decimal **strings**. Updates are full replacements of the submitted fields; missing optional values become `null`. Meal item values remain totals for the full consumed quantity. Nutrition helpers add Prisma Decimal values and return decimal strings for display or transport.
- `getDailyJournal` combines a day log, its meals/items and activities, optional independent weight, and derived nutrition totals. It returns an empty journal when no log exists. Operations return `{ ok: true, value }` or `{ ok: false, error: { code, message, issues? } }`, including validation, missing-record, conflict, and database errors.
- Meal create/update transactions keep the day and item writes together; activity moves use a transaction. A unique `(userId, date)` key and bounded retries handle concurrent day creation. Update and delete operations check ownership before changing records.
- `pnpm test` runs unit tests without a database. `pnpm test:db` requires `TEST_DATABASE_URL` in `.env`, creates `fitjournal_test` only if absent, applies the committed migration with `migrate deploy`, and runs integration tests there. A guard rejects the development database URL and any nonlocal or differently named target. The test database is never reset or truncated; each run uses new test user IDs. No Sprint 3 migration or schema change was needed.

## Daily journal and meal UI (Sprint 4)

`/journal/[date]` reads through `getDailyJournal` and does not create a row when no log exists. The homepage uses the seeded user's IANA timezone to choose today's date. Server Actions adapt the meal form's optional local `HH:mm` to a UTC instant, then call the existing service for strict Zod validation, ownership checks, transactions, and persistence. Nonexistent or ambiguous local times during daylight-saving changes are rejected. The form's live totals use browser-safe `decimal.js` arithmetic on the same saved item total fields; the server still derives authoritative totals after persistence. No schema change or migration was needed.

## Activity and weight UI (Sprint 5)

Activity and weight Server Actions parse form drafts, apply the existing Zod command schemas, and call the same user-scoped journal service. Optional activity fields become `null`; an entered calorie value sets `energyIsEstimate` to true. A running pace is calculated from positive duration and distance with decimal arithmetic and rounded to the nearest second for display. Pace has no database column. The daily journal shows its independent weight entry plus the eight most recent entries from `getWeightHistory`, already sorted by date. The existing `(userId, date)` weight uniqueness constraint handles concurrent attempts to record the same day. Deleting a weight entry leaves its `DailyLog`, meals, and activities intact. No schema change or migration was needed.

## AI Quick Entry approval (Sprint 6)

Parsing creates an editable draft in browser memory and makes no database write. Approval validates every proposed meal and activity through the existing command schemas, then calls `createEntriesAtomically` on the user-scoped journal service. That operation reuses the manual create helpers and writes the whole batch inside one Prisma transaction; a later failure rolls back earlier entries and the newly created `DailyLog`. The existing unique user/date key still guards concurrent day creation. Drafts, prompts, and conversations have no database table in this sprint. No schema change or migration was needed. See `docs/AI.md` for provider configuration and review flow.
