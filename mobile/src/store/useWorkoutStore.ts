import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { t } from '../i18n'
import { cancelRestAlert, scheduleRestAlert } from '../lib/restAlert'
import {
  clearSetQueue, dequeueSet, enqueueSet, isRetriableFailure, queuedSets, recordAttempt,
} from '../lib/setQueue'
import {
  buildSetPayload, CompletedSet, defaultSetsFor, firstLiveFrom, nextPosition, PlannedSet,
} from '../lib/workout'
import { LiftChoice, liftName, Receive, Start, variantKey } from '../lib/weightlifting'
import { FinishResult, PlanSuggestion, workoutService } from '../services/workout.service'
import { Exercise } from '../types'

/**
 * The workout in progress, from picking exercises to the Finish screen.
 * Ported from frontend/src/store/useWorkoutStore.ts, strength flow only for now.
 *
 * Two phases share this store:
 *   1. Planning: `selectedExercises` and their planned sets. Nothing is on the
 *      server yet.
 *   2. Live: `startSession()` creates the server session; every "Set done"
 *      POSTs one set straight away (or queues it when offline). Finishing
 *      POSTs the duration, and the server scores the session.
 *
 * The live phase is persisted (AsyncStorage), so closing the app, a crash or
 * the phone killing it mid-workout doesn't lose anything: you reopen on the
 * same set, with the same rest countdown.
 *
 * Differences from the web store:
 * - Times are epoch milliseconds (numbers), not Date objects: JSON can store
 *   them, so nothing has to be revived after a restart.
 * - The rest countdown lives here (deadline + pause), not in the RestTimer
 *   component, so it survives the app being closed and the notification
 *   can be scheduled from one place.
 * - Errors are codes, translated by the screens (the web stored English text).
 */

export interface SelectedExercise {
  exercise: Exercise
  sets: PlannedSet[]
  /** The server's id for this exercise in the session; set once registered */
  workoutExerciseId?: string
  skipped?: boolean
  /** The athlete changed a number: suggestions never overwrite it after that */
  edited?: boolean
  /** Why the suggested numbers are what they are (shown on Plan Sets) */
  suggestion?: Omit<PlanSuggestion, 'exerciseId' | 'sets'>
  /** Weightlifting lifts: the chosen variant and the max its % refers to */
  lift?: LiftChoice
  /** The athlete set the rest by hand; otherwise lifts rest by intensity */
  restManual?: boolean
}

/** A best beaten in this session, for the PR moment and the Finish screen. */
export interface SessionPr {
  exerciseId: string
  exerciseName: string
  liftStyle: string | null
  start: string | null
  receive: string | null
  reps: number
  weight: number
  /** The best it beat; null for a first record */
  previous: number | null
}

/** A running rest. Seconds would drift; a deadline doesn't. */
export interface RestState {
  /** Epoch ms when rest ends (meaningless while paused) */
  endsAt: number
  /** The full length, for the ring */
  targetSeconds: number
  /** Set while paused: how much was left at the pause */
  pausedLeftMs: number | null
}

export type LogError = 'notStarted' | 'notAttached' | 'rejected' | 'unsaved'

interface WorkoutState {
  selectedExercises: SelectedExercise[]
  suggestionsLoading: boolean

  sessionId: string | null
  /** Epoch ms */
  sessionStartedAt: number | null
  currentExerciseIndex: number
  currentSetIndex: number
  completedSets: CompletedSet[]
  rest: RestState | null

  startError: boolean
  logError: LogError | null
  /** Sets saved on the phone, waiting for a connection */
  queuedSetCount: number
  /** Every PR of this session, one per lift / variant / rep count */
  sessionPrs: SessionPr[]
  /** The PRs of the set just logged, for the celebration; cleared once shown */
  lastPrs: SessionPr[]
}

interface WorkoutActions {
  // ── planning ──
  addExercise: (exercise: Exercise) => void
  /** Add a weightlifting lift with its variant and opening sets */
  addLift: (exercise: Exercise, lift: LiftChoice, sets: PlannedSet[]) => void
  setLiftVariant: (exIdx: number, start: Start | null, receive: Receive | null) => void
  /** Replace an exercise's sets in one go (a preset or the % builder) */
  replaceSets: (exIdx: number, sets: PlannedSet[]) => void
  clearLastPrs: () => void
  removeExercise: (exerciseId: string) => void
  removeExerciseAt: (exIdx: number) => void
  updateSet: (exIdx: number, setIdx: number, patch: Partial<PlannedSet>) => void
  addSet: (exIdx: number) => void
  removeSet: (exIdx: number, setIdx: number) => void
  /** Copy one set's numbers to every set below it */
  copySetDown: (exIdx: number, setIdx: number) => void
  setExerciseRest: (exIdx: number, restSeconds: number) => void
  /** Replace untouched defaults with history-based suggestions */
  loadSuggestions: () => Promise<void>

  // ── live ──
  startSession: () => Promise<void>
  /** Log the current set. Resolves false if it wasn't saved (see logError). */
  completeSet: () => Promise<boolean>
  setCurrent: (exIdx: number, setIdx?: number) => void
  /** Move to the next set. Returns false when there is none (workout over). */
  advance: () => boolean
  startRest: (seconds: number) => void
  pauseRest: () => void
  resumeRest: () => void
  /** Add or remove seconds from the running rest */
  adjustRest: (deltaSeconds: number) => void
  endRest: () => void
  /** Send every queued set. Safe any time. Returns how many went through. */
  flushSetQueue: () => Promise<number>
  finishSession: () => Promise<FinishResult | null>
  /** Delete the unfinished session on the server and clear it here */
  discardSession: (sessionId: string) => Promise<void>
  clearErrors: () => void
  /** Clear everything (after finishing, and on logout) */
  reset: () => void
}

export type WorkoutStore = WorkoutState & WorkoutActions

const INITIAL: WorkoutState = {
  selectedExercises: [],
  suggestionsLoading: false,
  sessionId: null,
  sessionStartedAt: null,
  currentExerciseIndex: 0,
  currentSetIndex: 0,
  completedSets: [],
  rest: null,
  startError: false,
  logError: null,
  queuedSetCount: 0,
  sessionPrs: [],
  lastPrs: [],
}

// Guards against two overlapping calls (a double tap, a remount). Module
// variables rather than state: they must update synchronously.
let startInFlight: Promise<void> | null = null
let finishInFlight: Promise<FinishResult | null> | null = null

/** Apply `fn` to the exercise at `exIdx`, leave the rest alone. */
const mapAt = (
  list: SelectedExercise[],
  exIdx: number,
  fn: (se: SelectedExercise) => SelectedExercise,
) => list.map((se, i) => (i === exIdx ? fn(se) : se))

export const useWorkoutStore = create<WorkoutStore>()(
  persist(
    (set, get) => {
      /** "Set 2 · Bench Press" for what comes after the current set, for the notification */
      const nextLabel = (): string | null => {
        const { selectedExercises, currentExerciseIndex, currentSetIndex } = get()
        const next = nextPosition(selectedExercises, currentExerciseIndex, currentSetIndex)
        if (!next) return null
        return t('rest.nextLabel', {
          n: next.setIdx + 1,
          name: liftName(selectedExercises[next.exIdx].exercise),
        })
      }

      return {
        ...INITIAL,

        // ── planning ────────────────────────────────────────────────────────

        addExercise: (exercise) => {
          if (get().selectedExercises.some((se) => se.exercise.id === exercise.id)) return
          set((s) => ({
            selectedExercises: [
              ...s.selectedExercises,
              { exercise, sets: defaultSetsFor(exercise.modality) },
            ],
          }))
        },

        addLift: (exercise, lift, sets) => {
          if (get().selectedExercises.some((se) => se.exercise.id === exercise.id)) return
          set((s) => ({
            selectedExercises: [
              ...s.selectedExercises,
              // `edited`: history-based strength suggestions never replace a lift's % plan
              { exercise, sets, lift, edited: true },
            ],
          }))
        },

        setLiftVariant: (exIdx, start, receive) =>
          set((s) => ({
            selectedExercises: mapAt(s.selectedExercises, exIdx, (se) =>
              se.lift ? { ...se, lift: { ...se.lift, start, receive } } : se,
            ),
          })),

        clearLastPrs: () => set({ lastPrs: [] }),

        replaceSets: (exIdx, sets) =>
          set((s) => ({
            selectedExercises: mapAt(s.selectedExercises, exIdx, (se) =>
              sets.length > 0 ? { ...se, edited: true, sets } : se,
            ),
          })),

        removeExercise: (exerciseId) =>
          set((s) => ({
            selectedExercises: s.selectedExercises.filter((se) => se.exercise.id !== exerciseId),
          })),

        removeExerciseAt: (exIdx) =>
          set((s) => {
            const list = s.selectedExercises.filter((_, i) => i !== exIdx)
            // Keep pointing at the same exercise when one before it goes
            const cur = s.currentExerciseIndex > exIdx ? s.currentExerciseIndex - 1 : s.currentExerciseIndex
            return {
              selectedExercises: list,
              currentExerciseIndex: Math.min(cur, Math.max(0, list.length - 1)),
            }
          }),

        updateSet: (exIdx, setIdx, patch) =>
          set((s) => ({
            selectedExercises: mapAt(s.selectedExercises, exIdx, (se) => ({
              ...se,
              edited: true,
              sets: se.sets.map((st, j) => {
                if (j !== setIdx) return st
                const next = { ...st, ...patch }
                // Made reps can never exceed the reps (fewer reps drags it down)
                if (next.made != null) next.made = Math.max(0, Math.min(next.made, next.reps))
                return next
              }),
            })),
          })),

        addSet: (exIdx) =>
          set((s) => ({
            selectedExercises: mapAt(s.selectedExercises, exIdx, (se) => {
              // A copy of the last set is almost always what you want next
              const last = se.sets[se.sets.length - 1] ?? defaultSetsFor(se.exercise.modality)[0]
              return { ...se, edited: true, sets: [...se.sets, { ...last }] }
            }),
          })),

        removeSet: (exIdx, setIdx) =>
          set((s) => ({
            selectedExercises: mapAt(s.selectedExercises, exIdx, (se) =>
              // Never below one set: remove the exercise instead
              se.sets.length <= 1 ? se : { ...se, edited: true, sets: se.sets.filter((_, j) => j !== setIdx) },
            ),
          })),

        copySetDown: (exIdx, setIdx) =>
          set((s) => ({
            selectedExercises: mapAt(s.selectedExercises, exIdx, (se) => {
              const from = se.sets[setIdx]
              if (!from) return se
              return {
                ...se,
                edited: true,
                sets: se.sets.map((st, j) =>
                  j > setIdx ? { ...st, reps: from.reps, weight: from.weight, rpe: from.rpe } : st,
                ),
              }
            }),
          })),

        setExerciseRest: (exIdx, restSeconds) =>
          set((s) => ({
            selectedExercises: mapAt(s.selectedExercises, exIdx, (se) => ({
              ...se,
              restManual: true,
              sets: se.sets.map((st) => ({ ...st, restSeconds: Math.min(600, Math.max(0, restSeconds)) })),
            })),
          })),

        loadSuggestions: async () => {
          // Only strength and calisthenics have reps × load to progress
          // Squats picked as part of weightlifting keep their % plan (`lift` set)
          const eligible = get().selectedExercises.filter(
            (se) => !se.lift && (se.exercise.modality === 'Strength' || se.exercise.modality === 'Calisthenics'),
          )
          if (eligible.length === 0) return

          set({ suggestionsLoading: true })
          try {
            const suggestions = await workoutService.getPlanSuggestions(
              eligible.map((se) => ({ exerciseId: se.exercise.id, fallback: se.sets })),
            )
            const byId = new Map(suggestions.map((sg) => [sg.exerciseId, sg]))
            set((s) => ({
              suggestionsLoading: false,
              selectedExercises: s.selectedExercises.map((se) => {
                const sg = byId.get(se.exercise.id)
                if (!sg) return se
                const { exerciseId: _id, sets, ...meta } = sg
                // Numbers the athlete changed are never overwritten; only the explanation is added
                return se.edited ? { ...se, suggestion: meta } : { ...se, sets, suggestion: meta }
              }),
            }))
          } catch {
            // The defaults stay; the plan still works
            set({ suggestionsLoading: false })
          }
        },

        // ── live ────────────────────────────────────────────────────────────

        startSession: async () => {
          if (get().sessionId) return
          if (startInFlight) return startInFlight

          startInFlight = (async () => {
            try {
              set({ startError: false })
              const session = await workoutService.startSession()

              // Commit the id first: if registering an exercise fails below,
              // the session is still usable (completeSet registers late ones)
              const first = firstLiveFrom(get().selectedExercises, 0)
              set({
                sessionId: session.id,
                sessionStartedAt: Date.now(),
                currentExerciseIndex: Math.max(0, first),
                currentSetIndex: 0,
                completedSets: [],
                rest: null,
                sessionPrs: [],
                lastPrs: [],
              })

              const pending = get()
                .selectedExercises.map((se, i) => ({ se, i }))
                .filter(({ se }) => !se.skipped && !se.workoutExerciseId)

              // In parallel: one request per exercise
              const registered = await Promise.all(
                pending.map(async ({ se, i }) => {
                  const we = await workoutService.addExercise(session.id, {
                    exerciseId: se.exercise.id,
                    orderIndex: i + 1,
                  })
                  return [se.exercise.id, we.id] as const
                }),
              )
              // Matched by exercise id, not index
              const ids = new Map(registered)
              set((s) => ({
                selectedExercises: s.selectedExercises.map((se) => {
                  const id = ids.get(se.exercise.id)
                  return id ? { ...se, workoutExerciseId: id } : se
                }),
              }))
            } catch (err) {
              // Only a failure to create the session is fatal; a failed
              // registration is retried when that exercise's first set is logged
              if (!get().sessionId) set({ startError: true })
              throw err
            } finally {
              startInFlight = null
            }
          })()

          return startInFlight
        },

        completeSet: async () => {
          // Read everything up front: the athlete may move on during the awaits
          const { sessionId, selectedExercises, currentExerciseIndex: exIdx, currentSetIndex: setIdx } = get()
          if (!sessionId) {
            set({ logError: 'notStarted' })
            return false
          }
          const se = selectedExercises[exIdx]
          const plan = se?.sets[setIdx]
          if (!se || !plan) {
            set({ logError: 'rejected' })
            return false
          }

          let workoutExerciseId = se.workoutExerciseId
          if (!workoutExerciseId) {
            // Registering failed at start (or it was added later): try now
            try {
              const we = await workoutService.addExercise(sessionId, {
                exerciseId: se.exercise.id,
                orderIndex: exIdx + 1,
              })
              workoutExerciseId = we.id
              set((s) => ({
                selectedExercises: s.selectedExercises.map((x) =>
                  x.exercise.id === se.exercise.id ? { ...x, workoutExerciseId: we.id } : x,
                ),
              }))
            } catch {
              set({ logError: 'notAttached' })
              return false
            }
          }

          const payload = buildSetPayload(se.exercise.modality, workoutExerciseId, setIdx, plan, se.lift)
          try {
            const { prs } = await workoutService.logSet(sessionId, payload)
            if (prs.length > 0) {
              const found: SessionPr[] = prs.map((pr) => ({
                exerciseId: se.exercise.id,
                exerciseName: liftName(se.exercise),
                liftStyle: se.exercise.liftStyle ?? null,
                start: se.lift?.start ?? null,
                // As received: a PR caught in power belongs to the power variant
                receive: se.lift?.receive ? (plan.receive ?? se.lift.receive) : null,
                reps: pr.reps,
                weight: pr.weight,
                previous: pr.previous,
              }))
              const key = (p: SessionPr) => `${p.exerciseId}#${variantKey(p.start, p.receive)}#${p.reps}`
              set((s) => {
                // One entry per lift / variant / rep count: a heavier PR replaces an earlier one
                const merged = new Map(s.sessionPrs.map((p) => [key(p), p]))
                for (const p of found) {
                  const earlier = merged.get(key(p))
                  // Keep the best it beat at the start of the session
                  merged.set(key(p), earlier ? { ...p, previous: earlier.previous } : p)
                }
                return { sessionPrs: [...merged.values()], lastPrs: found }
              })
            }
          } catch (err) {
            // A 4xx would fail forever: tell the athlete. No answer: keep it on the phone.
            if (!isRetriableFailure(err)) {
              set({ logError: 'rejected' })
              return false
            }
            if (!(await enqueueSet(sessionId, payload))) {
              set({ logError: 'unsaved' })
              return false
            }
            set((s) => ({ queuedSetCount: s.queuedSetCount + 1 }))
            // Try right away; the network may already be back
            void get().flushSetQueue()
          }

          // One entry per set, like the server's upsert
          set((s) => ({
            logError: null,
            completedSets: s.completedSets.some(
              (cs) => cs.exerciseId === se.exercise.id && cs.setIndex === setIdx,
            )
              ? s.completedSets
              : [...s.completedSets, { exerciseId: se.exercise.id, setIndex: setIdx }],
          }))
          return true
        },

        setCurrent: (exIdx, setIdx = 0) => set({ currentExerciseIndex: exIdx, currentSetIndex: setIdx }),

        advance: () => {
          get().endRest()
          const { selectedExercises, currentExerciseIndex, currentSetIndex } = get()
          const next = nextPosition(selectedExercises, currentExerciseIndex, currentSetIndex)
          if (!next) return false
          set({ currentExerciseIndex: next.exIdx, currentSetIndex: next.setIdx })
          return true
        },

        startRest: (seconds) => {
          const endsAt = Date.now() + seconds * 1000
          set({ rest: { endsAt, targetSeconds: seconds, pausedLeftMs: null } })
          void scheduleRestAlert(endsAt, nextLabel())
        },

        pauseRest: () => {
          const { rest } = get()
          if (!rest || rest.pausedLeftMs != null) return
          set({ rest: { ...rest, pausedLeftMs: Math.max(0, rest.endsAt - Date.now()) } })
          void cancelRestAlert()
        },

        resumeRest: () => {
          const { rest } = get()
          if (!rest || rest.pausedLeftMs == null) return
          const endsAt = Date.now() + rest.pausedLeftMs
          set({ rest: { ...rest, endsAt, pausedLeftMs: null } })
          void scheduleRestAlert(endsAt, nextLabel())
        },

        adjustRest: (deltaSeconds) => {
          const { rest } = get()
          if (!rest) return
          const delta = deltaSeconds * 1000
          const targetSeconds = Math.max(5, rest.targetSeconds + deltaSeconds)
          if (rest.pausedLeftMs != null) {
            set({ rest: { ...rest, targetSeconds, pausedLeftMs: Math.max(0, rest.pausedLeftMs + delta) } })
            return
          }
          // Never into the past: at worst rest ends now
          const endsAt = Math.max(Date.now(), rest.endsAt + delta)
          set({ rest: { ...rest, targetSeconds, endsAt } })
          void scheduleRestAlert(endsAt, nextLabel())
        },

        endRest: () => {
          if (get().rest) set({ rest: null })
          void cancelRestAlert()
        },

        flushSetQueue: async () => {
          const pending = await queuedSets()
          let sent = 0
          for (const entry of pending) {
            try {
              await workoutService.logSet(entry.sessionId, entry.payload)
              await dequeueSet(entry.id)
              sent++
            } catch (err) {
              if (isRetriableFailure(err)) {
                // Still offline: the rest would fail the same way
                await recordAttempt(entry.id)
                break
              }
              // Rejected for good: drop it so the queue can drain
              await dequeueSet(entry.id)
            }
          }
          set({ queuedSetCount: (await queuedSets()).length })
          return sent
        },

        finishSession: async () => {
          if (finishInFlight) return finishInFlight
          const { sessionId, sessionStartedAt } = get()
          if (!sessionId || !sessionStartedAt) return null
          const duration = Math.max(0, Math.round((Date.now() - sessionStartedAt) / 1000))

          finishInFlight = (async () => {
            try {
              // Queued sets first: the server scores the session from the sets it has
              await get().flushSetQueue()
              const result = await workoutService.finishSession(sessionId, duration)
              void cancelRestAlert()
              set({ ...INITIAL })
              return result
            } finally {
              // Also on failure, so the Finish screen can retry
              finishInFlight = null
            }
          })()
          return finishInFlight
        },

        discardSession: async (sessionId) => {
          await workoutService.deleteSession(sessionId)
          // Only clear here if it was this phone's session
          if (get().sessionId === sessionId) get().reset()
        },

        clearErrors: () => set({ startError: false, logError: null }),

        reset: () => {
          void cancelRestAlert()
          set({ ...INITIAL })
        },
      }
    },
    {
      name: 'somatrack_workout',
      storage: createJSONStorage(() => AsyncStorage),
      // Only what's needed to resume. Errors and loading flags start fresh.
      partialize: (s) => ({
        sessionPrs: s.sessionPrs,
        selectedExercises: s.selectedExercises,
        sessionId: s.sessionId,
        sessionStartedAt: s.sessionStartedAt,
        currentExerciseIndex: s.currentExerciseIndex,
        currentSetIndex: s.currentSetIndex,
        completedSets: s.completedSets,
        rest: s.rest,
      }),
    },
  ),
)

/** Logout: the workout and its queued sets belong to the account signing out. */
export const resetWorkoutOnLogout = async () => {
  useWorkoutStore.getState().reset()
  await clearSetQueue()
}
