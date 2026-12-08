/**
 * Pure workout logic: no React, no React Native, no network. The store and the
 * screens call these, and because nothing here touches the phone they can be
 * unit-tested in plain Node.
 *
 * Ported from frontend/src/pages/Workout/helpers.ts and the helpers inside the
 * web's useWorkoutStore.
 */
import type { Exercise } from '../types'
import type { LiftChoice, MissReason, Receive } from './weightlifting'

/** One planned set. `reps`/`weight` are what the athlete intends to lift. */
export interface PlannedSet {
  reps: number
  weight: number
  /** 1–10; 0 means "not rated" (weightlifting sets don't use RPE) */
  rpe: number
  restSeconds: number
  /** Weightlifting: reps made out of `reps`. Absent means all made. */
  made?: number
  /** Weightlifting: how the bar was received, when not as planned (a snatch caught in power) */
  receive?: Receive
  /** Weightlifting: why the missed rep(s) were missed */
  missReason?: MissReason
}

/** The smallest piece of an exercise the helpers need (keeps them easy to test). */
export interface ExerciseSlot {
  exercise: Pick<Exercise, 'id' | 'name' | 'modality' | 'muscles' | 'liftMeta'>
  sets: PlannedSet[]
  skipped?: boolean
}

/** A logged set: which exercise, which set of it. */
export interface CompletedSet {
  exerciseId: string
  setIndex: number
}

// ── defaults ────────────────────────────────────────────────────────────────

/**
 * Placeholder sets until the server's suggestion arrives. Strength opens at
 * 0 kg: never a guessed weight.
 */
export function defaultSetsFor(modality: string): PlannedSet[] {
  switch (modality) {
    case 'Calisthenics':
      return [
        { reps: 10, weight: 0, rpe: 7, restSeconds: 75 },
        { reps: 8, weight: 0, rpe: 8, restSeconds: 75 },
        { reps: 8, weight: 0, rpe: 8, restSeconds: 75 },
      ]
    case 'Strength':
    default:
      return [
        { reps: 12, weight: 0, rpe: 7, restSeconds: 90 },
        { reps: 10, weight: 0, rpe: 8, restSeconds: 90 },
        { reps: 8, weight: 0, rpe: 9, restSeconds: 90 },
      ]
  }
}

// ── number bounds and steppers ──────────────────────────────────────────────

/** Same physical bounds as the server's schema. Negative load = calisthenics assistance. */
export const LOAD_MAX_KG = 1000
export const LOAD_MIN_KG = -200
export const REPS_MIN = 1
export const REPS_MAX = 999
export const REST_MAX_S = 600

export type NumberKind = 'weight' | 'reps' | 'rpe' | 'percent'

export const BOUNDS: Record<NumberKind, { min: number; max: number }> = {
  weight: { min: 0, max: LOAD_MAX_KG },
  reps: { min: REPS_MIN, max: REPS_MAX },
  rpe: { min: 1, max: 10 },
  // % of a max: up to 130 for pulls and jerk dips
  percent: { min: 1, max: 130 },
}

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/**
 * The next loadable weight from `kg`, one step up or down, on the backend's
 * plate grid: 1 kg below 10 kg, 2.5 kg above. Off-grid values snap to the grid.
 */
export function nextLoad(kg: number, dir: 1 | -1): number {
  // Probe just past `kg`, so on-grid values move a full step, and the step
  // size is the one on the side being entered (down from 10 is 9)
  const probe = kg + dir * 1e-6
  const step = Math.abs(probe) < 10 ? 1 : 2.5
  const n = dir > 0 ? Math.ceil(probe / step) : Math.floor(probe / step)
  // `+ 0` turns -0 into 0
  return clamp(n * step, LOAD_MIN_KG, LOAD_MAX_KG) + 0
}

/**
 * Reads what the athlete typed. Accepts "62.5" and the Greek "62,5".
 * Returns null for anything that isn't a number, so the caller keeps the old value.
 */
export function parseNumber(text: string, kind: NumberKind): number | null {
  const n = Number(text.trim().replace(',', '.'))
  if (text.trim() === '' || !Number.isFinite(n)) return null
  // Reps and RPE are whole numbers; weight keeps two decimals (microplates: 61.25)
  const rounded = kind === 'weight' ? Math.round(n * 100) / 100 : Math.round(n)
  return clamp(rounded, BOUNDS[kind].min, BOUNDS[kind].max)
}

// ── RPE colours ─────────────────────────────────────────────────────────────

/** green → yellow → orange → red, the brand status colours */
export function rpeColor(n: number): string {
  if (n <= 4) return '#4ADE80'
  if (n <= 6) return '#FACC15'
  if (n <= 8) return '#F97316'
  return '#EF4444'
}

/** The same colour, faint: the background of an unselected RPE button */
export function rpeTint(n: number): string {
  if (n <= 4) return 'rgba(74,222,128,0.14)'
  if (n <= 6) return 'rgba(250,204,21,0.14)'
  if (n <= 8) return 'rgba(249,115,22,0.16)'
  return 'rgba(239,68,68,0.16)'
}

// ── time ────────────────────────────────────────────────────────────────────

/** mm:ss, or h:mm:ss past an hour. Rounds first, so no fractions leak in. */
export function fmtTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mmss = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return h > 0 ? `${h}:${mmss}` : mmss
}

/** Rough session length for the plan screen: ~35 s of work per set, plus its rest. */
export function estimateMinutes(slots: ExerciseSlot[]): number {
  const seconds = slots.reduce(
    (sum, se) => (se.skipped ? sum : sum + se.sets.reduce((s, set) => s + 35 + set.restSeconds, 0)),
    0,
  )
  return Math.max(1, Math.round(seconds / 60))
}

// ── moving through the workout ──────────────────────────────────────────────

/** Index of the first exercise at or after `from` that isn't skipped, or -1. */
export function firstLiveFrom(slots: ExerciseSlot[], from: number): number {
  for (let i = from; i < slots.length; i++) if (!slots[i].skipped) return i
  return -1
}

/**
 * The set that comes after (exIdx, setIdx): the next set of the same exercise,
 * else set 1 of the next exercise that isn't skipped. null at the very end.
 */
export function nextPosition(
  slots: ExerciseSlot[],
  exIdx: number,
  setIdx: number,
): { exIdx: number; setIdx: number } | null {
  const ex = slots[exIdx]
  if (!ex) return null
  if (setIdx + 1 < ex.sets.length) return { exIdx, setIdx: setIdx + 1 }
  const next = firstLiveFrom(slots, exIdx + 1)
  return next < 0 ? null : { exIdx: next, setIdx: 0 }
}

/** True for the last set of the last live exercise: nothing to rest for after it. */
export const isFinalSet = (slots: ExerciseSlot[], exIdx: number, setIdx: number) =>
  slots[exIdx] != null && nextPosition(slots, exIdx, setIdx) == null

export const isSetDone = (
  completed: CompletedSet[],
  exerciseId: string | undefined,
  setIndex: number,
) => completed.some((cs) => cs.exerciseId === exerciseId && cs.setIndex === setIndex)

// ── the payload the API expects for one set ─────────────────────────────────

/** Exercise modality → the backend's SetType enum */
const MODALITY_SET_TYPE: Record<string, string> = {
  Strength: 'STRENGTH',
  Calisthenics: 'CALISTHENICS',
}

export interface SetPayload {
  workoutExerciseId: string
  setNumber: number
  setType: string
  rpe?: number
  restSeconds?: number
  reps?: number
  weight?: number
  addedWeight?: number
  /** Weightlifting detail (made reps, the variant, why a rep was missed), on a STRENGTH set */
  lift?: { madeReps: number; start: string | null; receive: string | null; missReason?: string }
}

/**
 * Builds the body of POST /workout/sessions/:id/sets. Only strength and
 * calisthenics are ported to mobile so far; cardio, mobility and WOD send
 * other fields and will add their own cases here.
 */
export function buildSetPayload(
  modality: string,
  workoutExerciseId: string,
  setIndex: number,
  set: PlannedSet,
  lift?: LiftChoice | null,
): SetPayload {
  // A weightlifting lift is a strength set plus its detail, whatever its modality
  if (lift) {
    const made = clamp(set.made ?? set.reps, 0, set.reps)
    return {
      workoutExerciseId,
      setNumber: setIndex + 1,
      setType: 'STRENGTH',
      restSeconds: set.restSeconds,
      // RPE isn't asked for in weightlifting; 0 means unrated and isn't sent
      ...(set.rpe >= 1 ? { rpe: set.rpe } : {}),
      reps: set.reps,
      weight: Math.max(0, set.weight),
      lift: {
        madeReps: made,
        start: lift.start,
        // As received, when that differs from the plan; lifts without options send none
        receive: lift.receive ? (set.receive ?? lift.receive) : null,
        ...(made < set.reps && set.missReason ? { missReason: set.missReason } : {}),
      },
    }
  }
  const setType = MODALITY_SET_TYPE[modality] ?? 'STRENGTH'
  const base = {
    workoutExerciseId,
    // The API counts sets from 1
    setNumber: setIndex + 1,
    setType,
    rpe: set.rpe,
    restSeconds: set.restSeconds,
  }
  return setType === 'CALISTHENICS'
    ? { ...base, reps: set.reps, addedWeight: set.weight }
    : { ...base, reps: set.reps, weight: Math.max(0, set.weight) }
}

// ── the Finish screen's summary ─────────────────────────────────────────────

export interface FinishSnapshot {
  exercises: { name: string; modality: string; count: number; topWeight: number; topReps: number }[]
  muscles: string[]
  setsLogged: number
  elapsed: number
}

/**
 * What was done, captured from the store BEFORE finishing clears it. Also the
 * fallback numbers if the server's summary never arrives.
 */
export function summariseSession(
  slots: ExerciseSlot[],
  completed: CompletedSet[],
  elapsed: number,
): FinishSnapshot {
  const done = slots.filter((se) => completed.some((cs) => cs.exerciseId === se.exercise.id))

  const exercises = done.map((se) => {
    const doneSets = completed
      .filter((cs) => cs.exerciseId === se.exercise.id)
      .map((cs) => se.sets[cs.setIndex])
      .filter((s): s is PlannedSet => s != null)
    // The heaviest set; on a tie the first one wins
    const best = doneSets.reduce((a, b) => (b.weight > a.weight ? b : a), doneSets[0] ?? { weight: 0, reps: 0 })
    return {
      name: se.exercise.liftMeta?.name ?? se.exercise.name,
      modality: se.exercise.modality ?? '',
      count: doneSets.length,
      topWeight: best?.weight ?? 0,
      topReps: best?.reps ?? 0,
    }
  })

  const muscles = new Set<string>()
  done.forEach((se) => se.exercise.muscles.forEach((m) => muscles.add(m.name)))

  return { exercises, muscles: [...muscles], setsLogged: completed.length, elapsed }
}

/** Client-side tonnage, for when the server's total isn't available. */
export const snapshotVolume = (s: FinishSnapshot) =>
  s.exercises.reduce((v, e) => v + Math.max(0, e.topWeight) * e.topReps * e.count, 0)

/** Filter chips built from the data: values that appear on 2+ items, most common first. */
export function commonValues(lists: string[][]): string[] {
  const counts = new Map<string, number>()
  for (const list of lists) for (const v of new Set(list)) counts.set(v, (counts.get(v) ?? 0) + 1)
  return [...counts.entries()]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([v]) => v)
}
