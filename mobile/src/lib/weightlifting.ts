/**
 * Weightlifting helpers for the app: pure, no React Native, so they can be
 * unit-tested in Node. The server owns records, maxes and PRs (see
 * backend/src/services/weightlifting.service.ts); this file only decides what
 * the screens offer and how numbers are stepped and shown.
 */
import type { MessageKey } from '../i18n'
import type { PlannedSet } from './workout'

export type LiftBase = 'SNATCH' | 'CLEAN' | 'JERK' | 'CLEAN_AND_JERK' | 'FRONT_SQUAT' | 'BACK_SQUAT'
export type LiftStyle = 'snatch' | 'clean' | 'jerk'
export type Experience = 'beginner' | 'intermediate' | 'advanced'
export type Start = 'floor' | 'hang_above_knee' | 'hang_knee' | 'hang_below_knee' | 'blocks' | 'front' | 'behind_neck'
export type Receive = 'squat' | 'power' | 'muscle' | 'split' | 'push'

/** A max, as the server reports it. Estimates are labelled as such in the UI. */
export interface Max {
  weight: number
  source: 'record' | 'logged' | 'estimate'
  from?: LiftBase
  date?: string | null
}

/** The variant chosen for a lift in today's plan, plus the max its % refers to. */
export interface LiftChoice {
  start: Start | null
  receive: Receive | null
  /** Snapshot of the reference max when the lift was added; null when unknown */
  max: { weight: number; estimated: boolean } | null
}

// ── options by experience ────────────────────────────────────────────────

/**
 * What each experience level is offered. A beginner sees the few variants
 * they'll actually use; an advanced lifter gets every position and receive.
 * The first option of each list is the classic (competition) form.
 */
const OPTIONS: Record<Experience, Record<LiftStyle, { starts: Start[]; receives: Receive[] }>> = {
  beginner: {
    snatch: { starts: ['floor', 'hang_knee'], receives: ['squat', 'power'] },
    clean: { starts: ['floor', 'hang_knee'], receives: ['squat', 'power'] },
    jerk: { starts: ['front'], receives: ['split', 'power'] },
  },
  intermediate: {
    snatch: { starts: ['floor', 'hang_above_knee', 'hang_knee', 'blocks'], receives: ['squat', 'power', 'muscle'] },
    clean: { starts: ['floor', 'hang_above_knee', 'hang_knee', 'blocks'], receives: ['squat', 'power', 'muscle'] },
    jerk: { starts: ['front', 'behind_neck'], receives: ['split', 'power', 'push'] },
  },
  advanced: {
    snatch: {
      starts: ['floor', 'hang_above_knee', 'hang_knee', 'hang_below_knee', 'blocks'],
      receives: ['squat', 'power', 'split', 'muscle'],
    },
    clean: {
      starts: ['floor', 'hang_above_knee', 'hang_knee', 'hang_below_knee', 'blocks'],
      receives: ['squat', 'power', 'split', 'muscle'],
    },
    jerk: { starts: ['front', 'behind_neck'], receives: ['split', 'power', 'push', 'squat'] },
  },
}

export const liftOptions = (style: LiftStyle, experience: Experience) => OPTIONS[experience][style]

/** The classic variant: from the floor (or the rack) and received the competition way. */
export const defaultVariant = (style: LiftStyle | null | undefined): { start: Start | null; receive: Receive | null } =>
  !style ? { start: null, receive: null } : style === 'jerk' ? { start: 'front', receive: 'split' } : { start: 'floor', receive: 'squat' }

/** Same key format as the server's records: `${start}|${receive}`, '' without options. */
export const variantKey = (start?: string | null, receive?: string | null): string =>
  start || receive ? `${start ?? ''}|${receive ?? ''}` : ''

export const START_LABEL: Record<Start, MessageKey> = {
  floor: 'wl.start.floor',
  hang_above_knee: 'wl.start.hangAboveKnee',
  hang_knee: 'wl.start.hangKnee',
  hang_below_knee: 'wl.start.hangBelowKnee',
  blocks: 'wl.start.blocks',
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

/**
 * The parts of a variant worth naming: the classic parts are left out, so a
 * floor squat snatch reads "Snatch" and a hang power snatch "Hang (knee) · Power".
 */
export const variantParts = (
  style: LiftStyle | null | undefined,
  start: string | null | undefined,
  receive: string | null | undefined,
): MessageKey[] => {
  if (!style) return []
  const classic = defaultVariant(style)
  const parts: MessageKey[] = []
  if (start && start !== classic.start) parts.push(START_LABEL[start as Start])
  if (receive && receive !== classic.receive) parts.push(RECEIVE_LABEL[receive as Receive])
  return parts
}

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
 * Rest by intensity: ~1.5 min for light technique work, 3 min from 85% up.
 * Two studies on elite lifters found 3 min kept technique and power between
 * maximal clean & jerks better than 2.
 */
export const restForPercent = (percent: number | null): number => {
  if (percent == null) return 120
  if (percent >= 85) return 180
  if (percent >= 75) return 120
  return 90
}

// ── default sets ─────────────────────────────────────────────────────────

/** What a lift is for, which decides its default sets. */
export const liftRole = (base: LiftBase, style: LiftStyle | null | undefined): 'classic' | 'cj' | 'squat' | 'pull' | 'overhead' => {
  if (base === 'FRONT_SQUAT' || base === 'BACK_SQUAT') return 'squat'
  if (base === 'CLEAN_AND_JERK') return 'cj'
  if (style) return 'classic'
  return base === 'CLEAN' ? 'pull' : 'overhead'
}

/** sets × reps @ % of the max, by role and experience */
const DEFAULTS: Record<ReturnType<typeof liftRole>, Record<Experience, { sets: number; reps: number; percent: number }>> = {
  classic: { beginner: { sets: 5, reps: 3, percent: 60 }, intermediate: { sets: 5, reps: 2, percent: 70 }, advanced: { sets: 5, reps: 2, percent: 75 } },
  cj: { beginner: { sets: 5, reps: 1, percent: 65 }, intermediate: { sets: 5, reps: 1, percent: 72 }, advanced: { sets: 5, reps: 1, percent: 78 } },
  squat: { beginner: { sets: 4, reps: 5, percent: 70 }, intermediate: { sets: 4, reps: 3, percent: 75 }, advanced: { sets: 4, reps: 3, percent: 80 } },
  pull: { beginner: { sets: 3, reps: 3, percent: 80 }, intermediate: { sets: 4, reps: 3, percent: 90 }, advanced: { sets: 4, reps: 3, percent: 95 } },
  overhead: { beginner: { sets: 3, reps: 3, percent: 50 }, intermediate: { sets: 4, reps: 2, percent: 60 }, advanced: { sets: 4, reps: 2, percent: 70 } },
}

/**
 * The sets a lift starts with in the plan. With a max: a percentage of it.
 * Without one: an empty bar (20 kg), to be adjusted; never a guessed weight.
 * `made` is left out: every rep counts as made until one is marked missed.
 */
export function defaultLiftSets(
  base: LiftBase,
  style: LiftStyle | null | undefined,
  experience: Experience,
  max: number | null | undefined,
): PlannedSet[] {
  const d = DEFAULTS[liftRole(base, style)][experience]
  const weight = max ? weightForPercent(max, d.percent) : 20
  const restSeconds = restForPercent(max ? d.percent : null)
  return Array.from({ length: d.sets }, () => ({ reps: d.reps, weight, rpe: 0, restSeconds }))
}
