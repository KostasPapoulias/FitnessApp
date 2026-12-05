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
- **Fatigue / readiness:** `fatigue*`, `readiness`, `sleep-readiness`. Tuning constants live in `prisma/fatigue-tuning.ts`.
- **Templates and scheduling:** `template`.
- **AI coach:** `ai`, `ai-tools` (tool calling), `ai-budget`. The provider is any OpenAI-compatible API, chosen by `AI_PROVIDER` in `lib/aiProvider.ts`. Re-run `scripts/compare-ai-models.ts` before changing the default model.
- **Notifications:** `notification-*`. Sending is web-push today (`lib/webpush.ts`). The mobile app will need Expo push tokens.
- **Exercise catalogue:** `exercise-catalogue`, `custom-exercise`. Source data is `prisma/exercise-catalogue.ts`, GIFs are in `public/exercises/`.

## Gotchas

- **Background jobs run in-process:** `lib/notificationScheduler.ts` and `lib/sessionSweeper.ts` run on `setInterval` and assume **one** long-running instance. `NOTIFICATION_SCHEDULER_ENABLED=false` on secondary machines, or notifications get sent twice. A host that sleeps will not run them.
- **Remote database round-trips:** batch independent queries with `Promise.all`. Each round-trip to a remote database costs latency.
- **CORS:** in production it only allows `https://somatrack.netlify.app`. Native mobile requests aren't subject to CORS.
- **Express route order:** literal paths go before params (`/sessions/active` before `/sessions/:id`).
- **Migrations:** schema changes always go through a migration. Never edit an applied migration.
- **`scripts/`:** one-off and diagnostic scripts (backups, AI smoke tests, data repair). Run them with `npx tsx scripts/<name>.ts`. They're not part of the build.
