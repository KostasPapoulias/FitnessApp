# frontend: React web app (legacy, being ported to `mobile/`)

**Status:** maintenance only. New features go in `mobile/`. Use this folder as the **reference implementation** when porting.

## Commands

```bash
npm run dev        # vite, http://localhost:5173
npm run lint
npm run typecheck
npm run build
```

Env: `VITE_API_URL` (defaults to `http://localhost:3001/api`). Deployed on Netlify (`netlify.toml` proxies `/exercise-media/*` to the backend).

## Structure (src/)

| Folder | Role | Reusable in mobile? |
|---|---|---|
| `types/` | Shared API types | Yes, as-is |
| `services/` | One axios wrapper per backend area. `api.ts` adds the JWT, `Accept-Language`, and logout on 401 | Mostly. Swap `localStorage` for SecureStore/AsyncStorage and `import.meta.env` for `process.env.EXPO_PUBLIC_*` |
| `store/` | zustand stores (auth, workout, fatigue, locale, onboarding, session prefs) | Yes. Change the `persist` storage to AsyncStorage |
| `i18n/` | `en.ts` / `el.ts` dictionaries, `useT()` hook, `t()` | Yes |
| `lib/` | Pure helpers (geo, pace coach, voice grammar, set queue) plus some browser-only ones (speech, haptics, runStorage) | Pure ones yes. Browser ones need native equivalents |
| `hooks/` | Browser APIs: geolocation, wake lock, speech, device tilt, offline queue | Rewrite with Expo modules |
| `pages/`, `components/` | React DOM + Tailwind UI. `pages/Workout/` is the workout flow | Rewrite as RN components. Read them for behaviour |
| `constants/` | Layout, chat, and voice command constants | Yes |

## Gotchas

- **Tailwind:** the config is `tailwind.config.js` (dark theme, `brand.*` / `dark.*` colours).
- **Notifications:** `public/sw.js` is the service worker for push and offline caching. It has no meaning in RN.
- **Capacitor:** `capacitor.config.ts` and the `@capacitor/*` deps were an earlier native wrapper, superseded by `mobile/`.
- **Auth on 401:** `services/api.ts` keeps a `CREDENTIAL_ENDPOINTS` list. A 401 from those endpoints means "wrong credential", not "signed out". Keep that behaviour when porting.
