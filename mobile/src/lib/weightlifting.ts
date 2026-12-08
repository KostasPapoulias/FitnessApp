/**
 * Weightlifting helpers for the app: pure, no React Native, so they can be
 * unit-tested in Node. The server owns records, maxes and PRs (see
 * backend/src/services/weightlifting.service.ts); this file decides what the
 * screens offer and how numbers are built, stepped and shown.
 * Coaching sources: backend/WEIGHTLIFTING.md.
 */
import type { MessageKey } from '../i18n'
import type { PlannedSet } from './workout'

export type LiftBase =
  'SNATCH' | 'CLEAN' | 'JERK' | 'CLEAN_AND_JERK' | 'FRONT_SQUAT' | 'BACK_SQUAT' | 'DEADLIFT'
export type LiftStyle = 'snatch' | 'clean' | 'jerk'
export type Experience = 'beginner' | 'intermediate' | 'advanced'
export type Start =
  'floor' | 'hang_above_knee' | 'hang_knee' | 'hang_below_knee' | 'blocks' | 'hip' | 'tall' | 'front' | 'behind_neck'
export type Receive = 'squat' | 'power' | 'muscle' | 'split' | 'push'
export type LiftFamily = 'snatch' | 'clean' | 'jerk' | 'clean_and_jerk' | 'strength'
export type LiftRole = 'lift' | 'drill' | 'overhead' | 'pull' | 'press' | 'squat' | 'hinge' | 'cj'
export type MissReason = 'forward' | 'behind' | 'press_out' | 'hesitated' | 'early_arms' | 'footwork' | 'other'

/** What the server says about a lift (from the catalogue's LIFTS) */
export interface LiftMeta {
  family: LiftFamily
  role: LiftRole
  order: number
  start?: Start
  receive?: Receive
  /** A lifter's name for a linked row ("Back Squat" for "Barbell Full Squat") */
  name?: string
  /** This lift's best classic single is the max of its base */
  max?: boolean
  /** Default % per experience, when the role's default doesn't fit */
  pct?: [number, number, number]
}

/** A max, as the server reports it. Estimates are labelled as such in the UI. */
export interface Max {
  weight: number
  source: 'record' | 'logged' | 'estimate'
  from?: LiftBase
  date?: string | null
}

/** A lift in today's plan: its preset start, planned receive, and the max its % refers to. */
export interface LiftChoice {
  start: Start | null
  receive: Receive | null
  /** Snapshot of the reference max when the lift was added; null when unknown */
  max: { weight: number; estimated: boolean } | null
}

export const FAMILIES: LiftFamily[] = ['snatch', 'clean', 'jerk', 'clean_and_jerk', 'strength']

export const FAMILY_LABEL: Record<LiftFamily, MessageKey> = {
  snatch: 'wl.family.snatch',
  clean: 'wl.family.clean',
  jerk: 'wl.family.jerk',
  clean_and_jerk: 'wl.family.cleanAndJerk',
  strength: 'wl.family.strength',
}

/** The lift whose max a base's percentages refer to, for "% of the snatch" */
export const BASE_LABEL: Record<LiftBase, MessageKey> = {
  SNATCH: 'wl.base.snatch',
  CLEAN: 'wl.base.clean',
  JERK: 'wl.base.jerk',
  CLEAN_AND_JERK: 'wl.base.cleanAndJerk',
  FRONT_SQUAT: 'wl.base.frontSquat',
  BACK_SQUAT: 'wl.base.backSquat',
  DEADLIFT: 'wl.base.deadlift',
}

export const START_LABEL: Record<Start, MessageKey> = {
  floor: 'wl.start.floor',
  hang_above_knee: 'wl.start.hangAboveKnee',
  hang_knee: 'wl.start.hangKnee',
  hang_below_knee: 'wl.start.hangBelowKnee',
  blocks: 'wl.start.blocks',
  hip: 'wl.start.hip',
  tall: 'wl.start.tall',
  front: 'wl.start.front',
  behind_neck: 'wl.start.behindNeck',
}

export const RECEIVE_LABEL: Record<Receive, MessageKey> = {
  squat: 'wl.receive.squat',
  power: 'wl.receive.power',
  muscle: 'wl.receive.muscle',
  split: 'wl.receive.split',
  push: 'wl.receive.push',
}

export const MISS_REASONS: MissReason[] = ['forward', 'behind', 'press_out', 'hesitated', 'early_arms', 'footwork', 'other']
export const MISS_LABEL: Record<MissReason, MessageKey> = {
  forward: 'wl.miss.forward',
  behind: 'wl.miss.behind',
  press_out: 'wl.miss.pressOut',
  hesitated: 'wl.miss.hesitated',
  early_arms: 'wl.miss.earlyArms',
  footwork: 'wl.miss.footwork',
  other: 'wl.miss.other',
}

/** The name lifters use: "Back Squat", not the catalogue's "Barbell Full Squat" */
export const liftName = (exercise: { name: string; liftMeta?: LiftMeta | null }): string =>
  exercise.liftMeta?.name ?? exercise.name

// ── receive options by experience ────────────────────────────────────────

/**
 * How a set may be logged as received. A beginner sees the ones that matter
 * (squat or power); an advanced lifter also split and muscle. The planned
 * receive is always offered.
 */
const RECEIVES: Record<Experience, Record<LiftStyle, Receive[]>> = {
  beginner: { snatch: ['squat', 'power'], clean: ['squat', 'power'], jerk: ['split', 'power', 'push'] },
  intermediate: { snatch: ['squat', 'power', 'muscle'], clean: ['squat', 'power', 'muscle'], jerk: ['split', 'power', 'push'] },
  advanced: {
    snatch: ['squat', 'power', 'split', 'muscle'],
    clean: ['squat', 'power', 'split', 'muscle'],
    jerk: ['split', 'power', 'push', 'squat'],
  },
}

export const receiveOptions = (style: LiftStyle, experience: Experience, planned: Receive | null): Receive[] => {
  const list = RECEIVES[experience][style]
  return planned && !list.includes(planned) ? [planned, ...list] : list
}

/** The lift's preset start and planned receive (none for lifts without options), and its max */
export const liftChoiceFor = (
  exercise: { liftStyle?: LiftStyle | null; liftMeta?: LiftMeta | null },
  max: Max | null,
): LiftChoice => ({
  start: exercise.liftStyle ? (exercise.liftMeta?.start ?? null) : null,
  receive: exercise.liftStyle ? (exercise.liftMeta?.receive ?? null) : null,
  max: max ? { weight: max.weight, estimated: max.source === 'estimate' } : null,
})

/** Same key format as the server's records: `${start}|${receive}`, '' without options. */
export const variantKey = (start?: string | null, receive?: string | null): string =>
  start || receive ? `${start ?? ''}|${receive ?? ''}` : ''

// ── numbers ──────────────────────────────────────────────────────────────

/** Share of the max, rounded; null without a max. */
export const percentOf = (weight: number, max: number | null | undefined): number | null =>
  max && max > 0 ? Math.round((weight / max) * 100) : null

/**
 * How far one tap moves the bar. Everyday jumps are 2.5 kg (the small change
 * plates); within 10% of the max they shrink to 1 kg, where PRs are made.
 */
export const loadStep = (weight: number, max: number | null | undefined): number =>
  max && weight >= max * 0.9 ? 1 : 2.5

/**
 * One step up or down, never below an empty technique bar. Kilo steps apply
 * once the bar is in the top 10%, or a 2.5 kg step would take it there, so
 * the approach to a PR goes 70 → 71 → 72 instead of jumping past.
 */
export const nextLiftLoad = (weight: number, dir: 1 | -1, max: number | null | undefined): number => {
  const nearMax = (w: number) => max != null && max > 0 && w >= max * 0.9
  const step = nearMax(weight) || nearMax(weight + dir * 2.5) ? 1 : 2.5
  const n = dir > 0 ? Math.ceil((weight + 1e-6) / step) : Math.floor((weight - 1e-6) / step)
  return Math.min(500, Math.max(5, Math.round(n * step * 100) / 100))
}

/** A percentage turned into a loadable weight on the same grid as the steppers. */
export const weightForPercent = (max: number, percent: number): number => {
  const raw = (max * percent) / 100
  const step = loadStep(raw, max)
  return Math.max(5, Math.round(raw / step) * step)
}

/**
 * Suggested rest by intensity: ~1.5 min for light technique work, 3 min from
 * 85% up. Two studies on elite lifters found 3 min kept technique and power
 * between maximal clean & jerks better than 2. A guide, never a countdown.
 */
export const restForPercent = (percent: number | null): number => {
  if (percent == null) return 120
  if (percent >= 85) return 180
  if (percent >= 75) return 120
  return 90
}

// ── building sets ────────────────────────────────────────────────────────

/** `sets` × `reps` at one percentage (or, without a max, an empty bar). */
export function prescribe(sets: number, reps: number, percent: number, max: number | null | undefined): PlannedSet[] {
  const weight = max ? weightForPercent(max, percent) : 20
  const restSeconds = restForPercent(max ? percent : null)
  return Array.from({ length: Math.max(1, sets) }, () => ({ reps, weight, rpe: 0, restSeconds }))
}

/**
 * A build-up: `sets` sets of `reps`, evenly from one % to another, on loadable
 * weights (singles 75 → 90% in 4 sets: 75, 80, 85, 90).
 */
export function buildUp(sets: number, reps: number, fromPct: number, toPct: number, max: number): PlannedSet[] {
  const n = Math.max(2, sets)
  return Array.from({ length: n }, (_, i) => {
    const pct = fromPct + ((toPct - fromPct) * i) / (n - 1)
    return { reps, weight: weightForPercent(max, pct), rpe: 0, restSeconds: restForPercent(Math.round(pct)) }
  })
}

/**
 * A PR attempt: singles at 70, 80, 87 and 93%, then the max + 1 kg (a kilo
 * PR is a PR). Without a max: a build to a heavy single from an empty bar, to
 * set a first baseline.
 */
export function prAttempt(max: number | null | undefined): PlannedSet[] {
  if (!max) return [20, 25, 30, 35, 40, 45].map((weight) => ({ reps: 1, weight, rpe: 0, restSeconds: 120 }))
  const warmups = [70, 80, 87, 93].map((pct) => ({
    reps: 1, weight: weightForPercent(max, pct), rpe: 0, restSeconds: restForPercent(pct),
  }))
  return [...warmups, { reps: 1, weight: Math.floor(max) + 1, rpe: 0, restSeconds: 180 }]
}

/** A suggested session for a lift: a straight %, a build-up, or a PR attempt */
export interface Preset {
  id: string
  label: MessageKey
  sets: number
  reps: number
  pct: number
  /** Build up to this % instead of a straight % */
  toPct?: number
  pr?: boolean
}

/** What a coach would typically write for each kind of lift */
const PRESETS: Record<LiftRole, Preset[]> = {
  lift: [
    { id: 'technique', label: 'wl.preset.technique', sets: 5, reps: 3, pct: 65 },
    { id: 'volume', label: 'wl.preset.volume', sets: 5, reps: 2, pct: 75 },
    { id: 'heavy', label: 'wl.preset.heavy', sets: 4, reps: 2, pct: 85 },
    { id: 'singles', label: 'wl.preset.singles', sets: 4, reps: 1, pct: 75, toPct: 90 },
    { id: 'pr', label: 'wl.preset.pr', sets: 5, reps: 1, pct: 70, pr: true },
  ],
  cj: [
    { id: 'technique', label: 'wl.preset.technique', sets: 5, reps: 1, pct: 70 },
    { id: 'heavy', label: 'wl.preset.heavy', sets: 4, reps: 1, pct: 85 },
    { id: 'singles', label: 'wl.preset.singles', sets: 4, reps: 1, pct: 75, toPct: 90 },
    { id: 'pr', label: 'wl.preset.pr', sets: 5, reps: 1, pct: 70, pr: true },
  ],
  drill: [
    { id: 'light', label: 'wl.preset.light', sets: 3, reps: 3, pct: 40 },
    { id: 'technique', label: 'wl.preset.technique', sets: 4, reps: 3, pct: 50 },
  ],
  overhead: [
    { id: 'technique', label: 'wl.preset.technique', sets: 4, reps: 3, pct: 60 },
    { id: 'strength', label: 'wl.preset.strength', sets: 4, reps: 2, pct: 80 },
    { id: 'heavy', label: 'wl.preset.heavy', sets: 3, reps: 1, pct: 85, toPct: 100 },
  ],
  pull: [
    { id: 'strength', label: 'wl.preset.strength', sets: 4, reps: 3, pct: 90 },
    { id: 'heavy', label: 'wl.preset.heavy', sets: 3, reps: 3, pct: 100 },
    { id: 'overload', label: 'wl.preset.overload', sets: 3, reps: 2, pct: 110 },
  ],
  press: [
    { id: 'volume', label: 'wl.preset.volume', sets: 4, reps: 5, pct: 55 },
    { id: 'strength', label: 'wl.preset.strength', sets: 4, reps: 3, pct: 70 },
  ],
  squat: [
    { id: 'volume', label: 'wl.preset.volume', sets: 5, reps: 5, pct: 70 },
    { id: 'strength', label: 'wl.preset.strength', sets: 5, reps: 3, pct: 80 },
    { id: 'heavy', label: 'wl.preset.heavy', sets: 4, reps: 2, pct: 80, toPct: 90 },
    { id: 'pr', label: 'wl.preset.pr', sets: 5, reps: 1, pct: 70, pr: true },
  ],
  hinge: [
    { id: 'volume', label: 'wl.preset.volume', sets: 3, reps: 5, pct: 65 },
    { id: 'strength', label: 'wl.preset.strength', sets: 4, reps: 3, pct: 80 },
  ],
}

/** The presets offered for a lift; a PR attempt only on a lift that defines a max */
export const presetsFor = (meta: LiftMeta | null | undefined): Preset[] =>
  PRESETS[meta?.role ?? 'lift'].filter((p) => !p.pr || meta?.max)

/** A preset turned into sets for a given max */
export function applyPreset(preset: Preset, max: number | null | undefined): PlannedSet[] {
  if (preset.pr) return prAttempt(max)
  if (preset.toPct != null && max) return buildUp(preset.sets, preset.reps, preset.pct, preset.toPct, max)
  return prescribe(preset.sets, preset.reps, preset.pct, max)
}

// ── default sets ─────────────────────────────────────────────────────────

/** sets × reps @ % of the max, by role and experience */
const DEFAULTS: Record<LiftRole, Record<Experience, { sets: number; reps: number; percent: number }>> = {
  lift: { beginner: { sets: 5, reps: 3, percent: 60 }, intermediate: { sets: 5, reps: 2, percent: 70 }, advanced: { sets: 5, reps: 2, percent: 75 } },
  cj: { beginner: { sets: 5, reps: 1, percent: 65 }, intermediate: { sets: 5, reps: 1, percent: 72 }, advanced: { sets: 5, reps: 1, percent: 78 } },
  drill: { beginner: { sets: 3, reps: 3, percent: 35 }, intermediate: { sets: 3, reps: 3, percent: 45 }, advanced: { sets: 3, reps: 3, percent: 50 } },
  overhead: { beginner: { sets: 3, reps: 3, percent: 50 }, intermediate: { sets: 4, reps: 2, percent: 65 }, advanced: { sets: 4, reps: 2, percent: 80 } },
  pull: { beginner: { sets: 3, reps: 3, percent: 85 }, intermediate: { sets: 4, reps: 3, percent: 95 }, advanced: { sets: 4, reps: 3, percent: 100 } },
  press: { beginner: { sets: 3, reps: 5, percent: 55 }, intermediate: { sets: 4, reps: 3, percent: 65 }, advanced: { sets: 4, reps: 3, percent: 75 } },
  squat: { beginner: { sets: 4, reps: 5, percent: 70 }, intermediate: { sets: 4, reps: 3, percent: 75 }, advanced: { sets: 4, reps: 3, percent: 80 } },
  hinge: { beginner: { sets: 3, reps: 5, percent: 60 }, intermediate: { sets: 3, reps: 5, percent: 65 }, advanced: { sets: 3, reps: 5, percent: 70 } },
}

const EXPERIENCE_INDEX: Record<Experience, 0 | 1 | 2> = { beginner: 0, intermediate: 1, advanced: 2 }

/**
 * The sets a lift starts with in the plan: its role's default for the
 * athlete's experience, at the lift's own % when it has one. Without a max:
 * an empty bar (20 kg), never a guessed weight.
 */
export function defaultLiftSets(meta: LiftMeta | null | undefined, experience: Experience, max: number | null | undefined): PlannedSet[] {
  const d = DEFAULTS[meta?.role ?? 'lift'][experience]
  const percent = meta?.pct?.[EXPERIENCE_INDEX[experience]] ?? d.percent
  return prescribe(d.sets, d.reps, percent, max)
}
