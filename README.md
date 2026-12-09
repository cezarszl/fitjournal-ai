# FitJournal AI

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-149eca?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169e1?logo=postgresql)

FitJournal AI is a private, single-owner nutrition and fitness journal. Track meals, workouts, and body weight; review trends; and use AI-assisted drafts that remain editable until you explicitly approve them. A separate public portfolio demo uses fictional browser-only data.

> **Portfolio demo:** Open `/demo` on an instance that includes this feature. The currently deployed owner application remains private; this change does not deploy the portfolio demo. Demo state is separate from the owner database and resets on reload.

## Features

- **Daily journal:** Calendar-date views for meals, nutrition, activities, and weight. Nutrition totals use saved values for the full consumed quantity.
- **AI Quick Entry:** Describe meals or completed activities in Polish or English. Analysis creates an editable draft; only explicit approval persists it. Nutrition estimates are labeled as estimates and can be corrected.
- **Food Library and saved meals:** Keep personal product references and reusable meal templates. Journal and template items retain nutrition snapshots so later library edits do not rewrite history.
- **Personal goals:** Configure optional calorie, macro, weight, and weekly running-distance targets. Goals are comparisons, not prescribed recommendations.
- **Statistics:** View deterministic summaries and charts from persisted journal records, with missing logging days distinguished from zero intake.
- **AI Coach:** Request educational daily or weekly feedback from persisted data. Analyses are on demand and are not stored. Provider mode is configurable; mock mode is intended for local development and automated checks.
- **Strava:** Connect an account, browse activities, and explicitly import or sync supported workouts into the same journal activity records. Successful new owner logins can queue automatic synchronization when a Strava connection exists. The configurable start date defaults to **2026-11-12 in Europe/Berlin**; earlier activities are excluded from automatic imports. Possible manual duplicates require review.
- **Localized interface:** Polish, English, and German, with responsive layouts and light and dark themes.
- **Owner-only access:** Email/password sign-in backed by Better Auth, database sessions, and Argon2id password hashing. Public registration and public password reset are disabled.

## Portfolio demo

The `/demo` experience is designed for visitors who want to explore the interface without an account. It starts in German and supports Polish and English. Its November 2026 meals, training, weight measurements, goals, products, templates, charts, AI examples, and Strava-like card are fictional. Demo edits exist only in that tab's React state; reset restores fixtures, and a reload creates a fresh session. The demo has no database access and does not invoke protected actions, OpenAI, Strava, or Vercel Queues.

The demo is not a second application account. Owner pages and mutations remain under Better Auth and server-side owner authorization. AI and Strava examples in the demo are explicitly simulated. The portfolio demo is not publicly available until this source change is separately reviewed and deployed.

No screenshots are currently included. If screenshots are added later, capture only `/demo` with its fictional fixtures, review every image for personal data, and provide desktop and mobile views with descriptive alt text. Do not use screenshots from the owner's journal.

## Technology

| Area | Technologies |
| --- | --- |
| Application | Next.js 16 App Router, React 19, TypeScript |
| UI | Tailwind CSS, shadcn/ui, Lucide, Recharts |
| Localization | next-intl (Polish, English, and German) |
| Data | PostgreSQL 17, Prisma ORM 7, `decimal.js`, Zod |
| Authentication | Better Auth, Prisma adapter, Argon2id |
| External services | OpenAI Responses API (optional), Strava API, Vercel Queues (automatic sync) |
| Tests | Vitest, Testing Library |

## Local development

### Prerequisites

- Node.js 22.12 or later on the 22.x line
- pnpm 10.6.1 (the version declared by `packageManager`)
- Docker Engine with Docker Compose

### Setup

1. Install dependencies and create a local environment file:

   ```sh
   pnpm install
   cp .env.example .env
   ```

   Keep `.env` private and untracked. The example is for local development; review it locally and replace any local-only values as needed.

2. Start PostgreSQL and apply the repository migrations:

   ```sh
   pnpm db:up
   pnpm db:migrate
   pnpm db:generate
   ```

   Docker Compose binds PostgreSQL to localhost and keeps its data in a named volume. Do not use development credentials or the local database for a public deployment.

3. Optionally add local sample data, then start Next.js:

   ```sh
   pnpm db:seed
   pnpm dev
   ```

   The seed is for local development only. Do not seed production. The app is available at `http://localhost:3000`.

The local development auth bypass is enabled by default for compatibility with the existing local journal workflow. To exercise the login screen locally, set `FITJOURNAL_DEV_AUTH_BYPASS` to `false`; production does not use this bypass.

### Owner setup

For a fresh database, provision the sole owner through the interactive CLI after migrations are current:

```sh
OWNER_PROVISIONING_ENABLED=true pnpm owner:provision
```

The command requires a terminal, a confirmation phrase, and hidden password entry. It does not create journal demo records. To change the owner password and revoke sessions:

```sh
OWNER_PASSWORD_CHANGE_ENABLED=true pnpm owner:change-password
```

Never pass passwords as command-line arguments or place them in source files. See [Authentication](docs/AUTHENTICATION.md) for the provisioning and recovery details.

### Useful commands

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the local Next.js development server |
| `pnpm build` | Create an optimized production build |
| `pnpm start` | Serve the production build locally |
| `pnpm typecheck` | Run TypeScript checks |
| `pnpm lint` | Run ESLint |
| `pnpm test` | Run unit and component tests |
| `pnpm test:watch` | Run Vitest in watch mode |
| `pnpm test:db` | Run database integration tests against the guarded isolated test database |
| `pnpm db:up` / `pnpm db:down` | Start or stop local Compose services (stopping preserves the named volume) |
| `pnpm db:migrate` | Apply/create local development migrations with Prisma Migrate |
| `pnpm db:generate` | Generate the Prisma Client |
| `pnpm db:seed` | Seed local sample data only |
| `pnpm db:status` | Check migration status |
| `pnpm db:studio` | Open Prisma Studio |

`pnpm test:db` prepares and migrates only the isolated `fitjournal_test` database; it does not reset or truncate it. Review pending migration SQL before running commands that apply migrations.

## Environment configuration

Copy `.env.example` to the ignored local `.env`. Configure values in the appropriate private environment manager; the following are **names only**:

| Variable | Use |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Local Docker Compose database |
| `DATABASE_URL` | Application and Prisma database connection |
| `TEST_DATABASE_URL` | Isolated integration-test database connection |
| `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET` | Authentication origin and signing secret |
| `FITJOURNAL_DEV_AUTH_BYPASS` | Local-only compatibility setting; ignored in production |
| `OWNER_PROVISIONING_ENABLED` | Temporary gate for the owner provisioning CLI |
| `OWNER_PASSWORD_CHANGE_ENABLED` | Temporary gate for the password-change CLI |
| `AI_PROVIDER`, `OPENAI_API_KEY`, `OPENAI_MODEL` | AI provider selection and optional OpenAI configuration |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_REDIRECT_URI` | Strava OAuth configuration |
| `STRAVA_ENCRYPTION_KEY` | Server-side encryption of persisted Strava tokens |
| `STRAVA_IMPORT_START_DATE` | Berlin-local lower bound for automatic imports |
| `STRAVA_SYNC_QUEUE_REGION` | Vercel Queue region |

AI Quick Entry uses the deterministic mock provider by default. Selecting the OpenAI provider and configuring its API key can incur separate API charges; ChatGPT subscriptions do not include API usage. No API key or other secret should use a `NEXT_PUBLIC_` name. See [AI configuration and data flow](docs/AI.md).

Strava uses the same callback path `/api/strava/callback` in local and production environments, with an explicitly configured origin in each environment. Automatic synchronization uses Vercel Queues; see the deployment runbook for queue configuration and remaining release gates. See [Strava setup and sync behavior](docs/STRAVA.md).

## Tests and checks

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm test:db
pnpm build
```

Database tests use only the isolated test database configured by `TEST_DATABASE_URL`. AI and Strava integrations are mocked in automated tests; tests and builds do not make paid OpenAI calls or import real Strava activities.

## Deployment status

The owner application is deployed at [fitjournal-ai.vercel.app](https://fitjournal-ai.vercel.app) and uses the existing production Neon database. **The portfolio demo in this change has not been deployed.** Do not use the demo branch as authorization to change production data, run migrations, or enable public owner operations. See [the deployment runbook](docs/DEPLOYMENT.md) for controlled release steps and remaining integration policy gates.

No local journal records or sample data should be copied into production. Do not run the local seed in production. The current Strava OAuth host checks are localhost-oriented, and automatic queue processing requires a configured Vercel project. Review [Production readiness](docs/PRODUCTION_READINESS.md) for the ordered deployment and security plan.

## Security and privacy

FitJournal is designed for one private owner. Authentication and server-side ownership checks protect private application operations; credentials and Strava tokens remain server-side, with Strava tokens encrypted at rest. AI analysis is explicitly requested, and Quick Entry drafts require user approval before persistence. The portfolio demo reads only fictional in-source fixtures and browser memory. Avoid entering information you do not want processed by an enabled external provider. Protect environment files and encryption keys, keep dependencies updated, and review the public-repository audit before changing repository visibility.

## Documentation

- [MVP scope and architecture](docs/MVP.md)
- [Database model and local database workflow](docs/DATABASE.md)
- [AI providers, drafts, and coaching](docs/AI.md)
- [Authentication and owner provisioning](docs/AUTHENTICATION.md)
- [Strava OAuth, import, and synchronization](docs/STRAVA.md)
- [Production readiness and deployment plan](docs/PRODUCTION_READINESS.md)
- [Portfolio demo isolation and repository audit](docs/PORTFOLIO_DEMO.md)

## Project status

This is an actively developed application. Features and deployment readiness may change; consult the documentation and review migrations before applying them. No license is declared in this repository.
