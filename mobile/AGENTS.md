This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## SomaTrack specifics

- **What this is:** the React Native port of `frontend/`. Read `frontend/AGENTS.md` for what can be reused and what has to be rewritten.
- **Approach:** port one feature at a time (auth, then workout logging, then history, …) through the whole stack, instead of all screens first.
- **Layout (`src/`):**
  - `app/`: routes.
  - `services/`: API calls, one file per backend area, mirroring `frontend/src/services`. All of them go through `services/api.ts` (axios, base `${API_URL}/api`).
  - `store/`: zustand stores, persisted with AsyncStorage.
  - `i18n/` and `types/`: copied from `frontend/` unchanged, apart from a Hermes `Intl.PluralRules` fallback in i18n.
  - `lib/`: helpers. `config.ts` reads `EXPO_PUBLIC_API_URL`.
  - `app/(app)/workout/`: the Workout tab stack (strength: browse → exercises → plan → active → finish; weightlifting is logged after training, not live: `lifts` (home) → `wl-log` (draft in `store/useLiftLogStore.ts`, rules in `lib/liftLog.ts`, saved with one `POST /weightlifting/log`), `wl-set` (a row's sets, native form-sheet), `wl-pick` (offers your list: `wl-list` hides catalogue lifts / adds strength exercises via `wl-add`, stored server-side, `summary.list`), `wl-complex`, `wl-maxes`, `lift-history` (the lift detail; numbers in `lib/liftStats.ts`, panels in `components/lifting/LiftProgress.tsx`, data via `components/lifting/useLiftHistory.ts`), `wl-chart` (its chart full screen; charts scrub with `components/lifting/useScrub.ts`), plus `wl-brief`, `wl-warmup-ref`, `wl-setup`, `wl-insights`, `wl-meet`. Shared lifting UI is in `components/lifting/`). Strength state is in `store/useWorkoutStore.ts`. Weightlifting design notes: `backend/WEIGHTLIFTING.md`. WODs: `wod` (hub) → `wod-build` → `wod-live` (the clock, computed from saved times in `lib/wod.ts clockAt`) or straight to `wod-result`; `wod-pick` adds movements; `wod-scan` reads a board photo (picked in `components/wod/boardScan.ts`, shrunk to 1600 px in `lib/boardPhoto.ts`) and opens it in the builder to check. The draft and a running clock are in `store/useWodStore.ts` (persisted), UI bits in `components/wod/`.
  - `app/(app)/(home)/`: Home, History, Progress. Tapping a Strength card's chart opens `exercise-progress`, a native form sheet (numbers in `lib/exerciseProgress.ts`).
  - `app/(app)/profile/`: the Profile tab, a stack: `index` (ported from the web Profile), `edit` (modal), `setup` (equipment, injuries), `security` (password, sign out everywhere). Sleep and nutrition logging are left out of the app for now. Shared state in `store/useProfileStore.ts`; cards in `components/profile/`. The data export is a PDF for the share sheet (`lib/exportReport.ts`, expo-print + expo-sharing). Not ported yet: web Notifications (web push) and the PIN lock.
  - `app/(app)/calendar/`: the Calendar tab, a stack: `index` (Month / Activity / Muscles tabs, bodies in `components/calendar/`; `?date=YYYY-MM-DD` opens a day, which History rows use), `exercise` (a day's exercise: sets and note, form sheet) and `set` (correct or remove a set, a second sheet). The sheets take ids in the URL and read the day from `store/useCalendarStore.ts`, whose edit actions re-read the day, month, streak and fatigue. Not ported: a run's route map (MapLibre).
  - `app/(app)/ai/`: the AI tab, a stack: `index` (the hub: what the coach sees, quick questions, recent chats) and `[threadId]` (a conversation; `new` until the first reply creates the thread, `?ask=` sends a first message). An inverted FlatList keeps it pinned to the newest message; proposal cards sit under the reply that drafted them. A WOD card (`components/chat/WodProposalCard.tsx`) carries the whole WOD: Start live / Log result / Edit copy it into `useWodStore` and open the Workout tab's WOD screens; only Save goes to the server. UI in `components/chat/`, calls in `services/ai.service.ts`. The model is the backend's choice (`AI_MODEL`), so switching models needs no app change.
  - **Training focus** (`lib/trainingFocus.ts`, `UserProfile.trainingFocus`): weightlifting / bodybuilding / calisthenics / cardio / mixed, asked in onboarding (step 2, after the intro) and changed from Profile (`profile/focus`, a sheet; `components/profile/FocusChoices.tsx` is shared). It orients the app: the Plan tab lists and preselects its type, Home shows `components/home/WeightliftingCard.tsx` to a weightlifter, the AI hub picks its quick questions, and the backend coach adds a brief for it (`backend/src/services/ai-focus.service.ts`). The old "goal" is not asked or shown on mobile (the column stays; the web still uses it).
  - `components/muscle/`: the body map, drawn with `react-native-svg`. `bodyPaths.ts` is generated from `assets/body/*.svg` by `node scripts/build-body-paths.mjs`; don't edit it by hand.
- **Auth:**
  - The JWT lives in SecureStore via `lib/tokenStorage.ts`, which also keeps an in-memory copy so axios can read it synchronously.
  - `useAuthStore.bootstrap()` runs once at launch. Until it finishes, `isBootstrapping` is true.
  - A 401 (except from credential endpoints) calls `logout()` through `setUnauthorizedHandler`. Navigation then reacts to `isAuthenticated`, with no manual redirects.
  - Network errors do **not** sign the user out.
- **Styling:** NativeWind v4 (Tailwind 3). Use `className` on RN components. The theme in `tailwind.config.js` matches the web (`bg-dark-900`, `text-brand-teal`, `rounded-card`, …). `global.css` is imported only in `src/app/_layout.tsx`.
  - **Light / dark theme:** themed colours live only in `src/theme/palette.js`. Tailwind turns them into CSS variables, so `bg-dark-900` / `text-dark-100` / `text-brand-teal` switch by themselves. Never hardcode a hex or `text-white`. Props that take a colour (tab bar, headers, spinners, SVG) read `useThemeColors()`. The choice (System / Light / Dark) is `useThemeStore`, kept on the device.
- **Backend URL:** `EXPO_PUBLIC_API_URL` has **no `/api` suffix** (services add the path).
  - Dev: set it in `.env.local`. It's either the Render URL, or the Mac's LAN IP (`http://<ip>:3001`) for a local backend. Never `localhost` on a phone.
  - EAS builds: `.env.local` is gitignored and not uploaded, so the URL is set per profile in `eas.json`.
  - Values are inlined at bundle time, so restart with `npx expo start -c` after changing them.
- **Builds:** see `RELEASING.md`. In short:
  - There are two app variants (`app.config.js`, picked with `APP_VARIANT`). **SomaTrack Dev** (`…somatrack.dev`) is Debug and loads code from Metro. **SomaTrack** is the standalone Release build / APK.
  - Build them with `npm run ios:dev`, `npm run ios:release` and `npm run apk`. The iOS scripts run `prebuild --clean` and skip the build cache; don't swap in plain `expo run:ios`, which mixes up Debug and Release.
  - `npm run apk` sets `EAS_NO_VCS=1`, and the root `/.easignore` decides what gets uploaded. Otherwise EAS uploads the whole repo plus its git history (~50 MB, with the backend GIFs) instead of ~2 MB. When adding top-level folders, keep `.easignore` in sync.
  - JS-only changes reach the standalone apps through **EAS Update**: `npm run update -- "msg"` publishes to the `preview` channel. `runtimeVersion` is a fingerprint, so native changes need a rebuild. `fingerprint.config.js` leaves npm scripts out of the fingerprint. For published updates, `EXPO_PUBLIC_*` comes from the EAS `preview` environment, not `.env.local`.
- **Native modules installed ahead of use** (Dec 2026, so features ship as updates, not rebuilds): `expo-haptics`, `expo-notifications` (local only: `enableRemoteNotifications: false`; push needs a paid Apple account and the entitlement breaks free signing), `expo-speech`, `expo-location` + `expo-task-manager` (background location on), `expo-sensors`, `@react-native-community/netinfo`, `@react-native-community/datetimepicker`, `expo-sharing`, `expo-print`, `expo-local-authentication`, `expo-audio` (no microphone; needs `expo-asset`), `expo-image-picker` + `expo-image-manipulator` (WOD board photo; camera and photo-library texts). Use these before adding new native packages. Permission texts are in `app.json` (en) and `locales/el.json` (el); changing either needs a rebuild.
- **Testing on device:**
  - iPhone with **no paid Apple account**: Expo Go, or a dev build signed with a free Apple ID. Free signing expires after 7 days and allows 3 apps.
  - Android: an APK.
- **Expo Go limits:** maps (MapLibre), speech recognition, and native push need a development build.
- **Ignored:** `example/` is the original Expo template, gitignored, for reference only.
- **Who writes the code:** the developer is learning. Explain how things are wired, and keep patterns clean and consistent.
