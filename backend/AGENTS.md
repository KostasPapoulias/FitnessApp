# backend: Express + Prisma API

## Commands

```bash
npm run dev          # tsx watch src/server.ts (port 3001)
npm run typecheck    # includes tests
npm test             # node:test via tsx, src/**/*.test.ts
npm run build        # tsc -> dist/
npx prisma migrate dev --name <change>   # schema change
npx prisma db seed                        # exercise catalogue, muscles, equipment
```

Env: copy `.env.example` to `.env`. Only `DATABASE_URL` and `JWT_SECRET` (32+ chars) are required. Every other feature (AI, push, email, maps) turns itself off cleanly when its key is missing. `lib/env.ts` refuses to boot without the required pair.

## Request flow

`routes/*.routes.ts` → `controllers/*.controller.ts` → `services/*.service.ts` → `lib/prisma.ts`

- **Routes:** wiring plus a JSDoc `@route` block. Protected routers call `router.use(verifyToken)` (`middleware/auth.middleware.ts`), which sets `req.userId`.
- **Controllers:** parse and validate input (zod schemas in `schemas/`, helper in `lib/validate.ts`), call services, and shape `{ success, data | error }`. Log with `lib/logger`, not `console`.
- **Services:** the domain logic, with no Express types. They're pure where possible, so they can be unit-tested (see the `*.test.ts` next to them).
- **`server.ts`:** middleware order matters. Request logger, then locale, then CORS, then JSON, then the `/exercise-media` static GIFs, then `/health`, then the rate limiter, then `/api/*`.

## Domain map (services/)

- **Workout logging:** `workout-*`, `session-scoring`, `starting-load`, `training-load`, `training-constraints`. Set types are separate tables: `SetStrength`, `SetCalisthenics`, `SetCardio` (+ `RunTrack`), `SetWOD`, `SetMobility`.
- **Weightlifting:** `weightlifting` (pure rules: options, bests, PRs, max estimates) and `weightlifting-records` (database side). A lift set is a STRENGTH set plus a `SetLift` row (made reps, start, receive). Design and coaching sources are in `WEIGHTLIFTING.md`; the AI-coach brief is code now (`services/ai-focus.service.ts`).
- **WODs:** `wod` (pure rules: formats, score checks and comparison, and `wodSetWrites`, which turns one score into a SetWOD row per movement for fatigue), `wod-records` (database side: library, saved WODs, `logResult`, one transaction like the weightlifting log), `wod-benchmarks` (Fran, Cindy, Murph… as code; a test checks that every movement name is in the catalogue). Written movement names ("T2B", "air bike") are matched by `matchMovement` (aliases in `wod.service.ts`), else kept as text. A result is a `WodResult` row (the score, feel, Rx/scaled) plus a finished session. `wod-scan` reads a photo of the board (`POST /api/wods/scan`, the only route with a 6 MB body limit) with the provider's vision model (`AI_VISION_MODEL`; the nvidia preset defaults to `nemotron-3.5-super-vl`, since the coach's model reads text only); `parseBoard` drops entries that aren't complete WODs. `wod-input` turns the AI's loose WOD (coach or board) into a validated spec.
- **Fatigue / readiness:** `fatigue*`, `readiness`, `sleep-readiness`. Tuning constants live in `prisma/fatigue-tuning.ts`.
- **Templates and scheduling:** `template`.
- **AI coach:** `ai`, `ai-tools` (tool calling, incl. `get_weightlifting`, `get_wod_history`, and `propose_wod`, which drafts a WOD card; WOD requests are detected by `wantsWod` so the loop steers to it), `ai-budget`, `ai-focus` (a brief per training focus; the weightlifting brief lives there). The athlete's focus is `UserProfile.trainingFocus` (`lib/trainingFocus.ts`). The provider is any OpenAI-compatible API, chosen by `AI_PROVIDER` in `lib/aiProvider.ts`. Re-run `scripts/compare-ai-models.ts` before changing the default model.
- **Notifications:** `notification-*`. Sending is web-push today (`lib/webpush.ts`). The mobile app will need Expo push tokens.
- **Exercise catalogue:** `exercise-catalogue`, `custom-exercise`. Source data is `prisma/exercise-catalogue.ts`, GIFs are in `public/exercises/`.

## Gotchas

- **Background jobs run in-process:** `lib/notificationScheduler.ts` and `lib/sessionSweeper.ts` run on `setInterval` and assume **one** long-running instance. `NOTIFICATION_SCHEDULER_ENABLED=false` on secondary machines, or notifications get sent twice. A host that sleeps will not run them.
- **Remote database round-trips:** batch independent queries with `Promise.all`. Each round-trip to a remote database costs latency.
- **CORS:** in production it only allows `https://somatrack.netlify.app`. Native mobile requests aren't subject to CORS.
- **Express route order:** literal paths go before params (`/sessions/active` before `/sessions/:id`).
- **Migrations:** schema changes always go through a migration. Never edit an applied migration.
- **`scripts/`:** one-off and diagnostic scripts (backups, AI smoke tests, data repair). Run them with `npx tsx scripts/<name>.ts`. They're not part of the build.

## Deployment

- **API:** Render free plan, defined by the Blueprint in `/render.yaml` (`rootDir: backend`). On every deploy it runs `prisma migrate deploy` before `npm start`.
- **Database:** Supabase Postgres. `DATABASE_URL` is the **Session pooler** URI. Don't use the direct `db.<ref>.supabase.co` host: it's IPv6-only, and Render can't reach it.
- **Data API off:** Prisma creates its tables in `public`, without row-level security. The Supabase Data API (PostgREST) must stay **disabled** (Project Settings → Data API), or the tables are readable over REST.
- **Keep-alive:** cron-job.org calls `GET /health/db` every 10 min. One query keeps both awake: Render sleeps after 15 min idle, and Supabase pauses after a week without queries.
- **Seeding** is idempotent and runs from a laptop: `DATABASE_URL=<supabase> npx prisma db seed`.
