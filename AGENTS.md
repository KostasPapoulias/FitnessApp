# SomaTrack

A fitness tracking app: strength, calisthenics, cardio and run tracking, WODs, mobility, a muscle fatigue / readiness model, workout templates and scheduling, push notifications, and an AI coach. Two languages: English and Greek (`en` / `el`).

## Layout

| Folder | What | Status |
|---|---|---|
| `backend/` | Express + Prisma + PostgreSQL REST API (`/api/*`) | Active. See `backend/AGENTS.md` |
| `frontend/` | React + Vite + Tailwind + zustand web app (PWA, also wrapped with Capacitor) | Being replaced by `mobile/`; **no new features here** |
| `mobile/` | Expo / React Native app (expo-router) | Active migration target. See `mobile/AGENTS.md` |
| `pictures/` | Design references (body maps, exercise images). Not imported by code | Reference only |
| `.github/workflows/ci.yml` | CI: backend typecheck/test/build, frontend lint/typecheck/build | |

## Current direction (Dec 2026)

1. Port the web frontend to React Native in `mobile/`, one feature at a time.
2. Installable builds without Expo Go: an iOS dev build with a free Apple ID, and an Android APK.
3. Hosting: Postgres on Supabase, the Express API on a free host. Railway production was shut down and its data is gone.
4. New feature area: Olympic weightlifting. Build it mobile-first, never in `frontend/`.

The developer is learning React Native. Explain how the pieces are wired, and prefer clean, maintainable patterns over clever ones.

## Cross-cutting rules

- **Language:** TypeScript everywhere. Run each package's own `typecheck` / `tsc --noEmit` before calling work done.
- **Auth:** custom JWT (bcrypt + `jsonwebtoken`). Clients send `Authorization: Bearer <token>` and `Accept-Language: en|el`.
- **API shape:** responses are `{ success: boolean, data?, error? }`. Every user-owned query is scoped to `req.userId`.
- **i18n:** every user-facing string goes in both `en` and `el`. That covers the client dictionaries and server messages (`backend/src/lib/messages.el.ts`).
- **Secrets:** they stay on the backend, never in client env vars. That includes AI keys, VAPID and Resend. `EXPO_PUBLIC_*` / `VITE_*` variables are public.
- **No root package:** each folder installs and runs on its own (`cd backend && npm i`, etc.).
