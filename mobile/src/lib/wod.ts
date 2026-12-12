import type { MessageKey } from '../i18n'
import type { Feel } from './weightlifting'

/**
 * WODs on the phone: the shapes the server uses (backend/src/services/wod.service.ts)
 * and the pure rules the screens share: what each format's clock shows at a
 * given moment, and how a score reads.
 *
 * No sets are logged one by one. A WOD is a spec (format, timing, movements)
 * and, once done, one score: a time, or rounds + reps. The server turns that
 * into per-movement work for fatigue.
 */

export const WOD_FORMATS = ['amrap', 'fortime', 'emom', 'intervals', 'deathby'] as const
export type WodFormat = (typeof WOD_FORMATS)[number]

export const FORMAT_LABEL: Record<WodFormat, MessageKey> = {
  amrap: 'wod.fmt.amrap',
  fortime: 'wod.fmt.fortime',
  emom: 'wod.fmt.emom',
  intervals: 'wod.fmt.intervals',
  deathby: 'wod.fmt.deathby',
}

export const FORMAT_HINT: Record<WodFormat, MessageKey> = {
  amrap: 'wod.fmtHint.amrap',
  fortime: 'wod.fmtHint.fortime',
  emom: 'wod.fmtHint.emom',
  intervals: 'wod.fmtHint.intervals',
  deathby: 'wod.fmtHint.deathby',
}

export interface WodMovement {
  /** A catalogue exercise; null = a text line (counted in the WOD, not in fatigue) */
  exerciseId?: string | null
  name: string
  reps?: number | null
  weightKg?: number | null
  distanceM?: number | null
  calories?: number | null
  seconds?: number | null
  note?: string | null
}

export interface WodSpec {
  format: WodFormat
  capSec?: number | null
  rounds?: number | null
  /** Reps per round for every movement, e.g. [21, 15, 9] */
  scheme?: number[] | null
  intervalSec?: number | null
  workSec?: number | null
  restSec?: number | null
  alternate?: boolean | null
  movements: WodMovement[]
}

export interface WodResult {
  id: string
  sessionId: string
  wodId: string | null
  benchmark: string | null
  name: string
  format: WodFormat
  dateTime: string
  durationSec: number | null
  timeSec: number | null
  rounds: number | null
  reps: number | null
  finished: boolean
  scaled: boolean
  feel: Feel | null
  mode: 'live' | 'logged'
}

interface Stats {
  best: WodResult | null
  timesDone: number
  lastDoneAt: string | null
}

export interface SavedWod extends Stats {
  id: string
  name: string
  format: WodFormat
  spec: WodSpec
  source: 'manual' | 'photo' | 'coach'
  updatedAt: string
}

export interface BenchmarkWod extends Stats {
  key: string
  name: string
  kind: 'girl' | 'hero'
  format: WodFormat
  spec: WodSpec
}

export interface WodLibrary {
  mine: SavedWod[]
  benchmarks: BenchmarkWod[]
  recent: WodResult[]
}

/** A new WOD's starting point per format, so switching format always gives a doable spec */
export const DEFAULTS: Record<WodFormat, Omit<WodSpec, 'format' | 'movements'>> = {
  amrap: { capSec: 12 * 60 },
  fortime: { rounds: 3, capSec: null },
  emom: { intervalSec: 60, rounds: 10, alternate: false },
  intervals: { workSec: 20, restSec: 10, rounds: 8 },
  deathby: { intervalSec: 60 },
}

export const withFormat = (spec: WodSpec, format: WodFormat): WodSpec => ({ format, ...DEFAULTS[format], movements: spec.movements })

/** What's missing before the WOD can start; null when it can */
export function specProblem(spec: WodSpec): MessageKey | null {
  if (!spec.movements.length) return 'wod.needMovement'
  if (spec.format === 'amrap' && !spec.capSec) return 'wod.needCap'
  if (spec.format === 'emom' && !spec.rounds) return 'wod.needIntervals'
  return null
}

/** How long it runs when nothing ends it early; null = open (for time without a cap, Death By) */
export function plannedSeconds(spec: WodSpec): number | null {
  switch (spec.format) {
    case 'amrap':
    case 'fortime':
    case 'deathby':
      return spec.capSec ?? null
    case 'emom':
      return (spec.rounds ?? 0) * (spec.intervalSec ?? 60) || null
    case 'intervals':
      // No rest after the last interval
      return (spec.rounds ?? 0) * ((spec.workSec ?? 0) + (spec.restSec ?? 0)) - (spec.restSec ?? 0) || null
  }
}

/** Rounds the WOD has, for time (a scheme sets them) */
export const totalRounds = (spec: WodSpec) => (spec.scheme?.length ? spec.scheme.length : (spec.rounds ?? 1))

/** Reps of one movement in a round (round 0-based): the scheme wins */
export const repsIn = (spec: WodSpec, m: WodMovement, round = 0) => spec.scheme?.[round] ?? m.reps ?? null

// ── the live clock ─────────────────────────────────────────────────────────

export interface ClockState {
  /** Seconds since GO */
  elapsed: number
  /** What the big clock shows: counting down (AMRAP, an interval) or up (for time) */
  display: number
  /** The cap, the last interval or the last work period is over */
  over: boolean
  /** Interval formats: which one (0-based), and how many */
  interval?: number
  intervals?: number | null
  /** Intervals: working or resting */
  working?: boolean
  /** Seconds to the next interval / work / rest change */
  toNext?: number
}

/**
 * The clock at `now`, from when it started. Computed, never counted: the
 * same deadline idea as hooks/useNow, so it's right after the app was in the
 * background, or killed and opened again.
 */
export function clockAt(spec: WodSpec, startAt: number, now: number): ClockState {
  const elapsed = Math.max(0, (now - startAt) / 1000)
  const cap = plannedSeconds(spec)
  switch (spec.format) {
    case 'amrap':
      return { elapsed, display: Math.max(0, (cap ?? 0) - elapsed), over: cap != null && elapsed >= cap }
    case 'fortime':
      return { elapsed, display: cap != null ? Math.min(elapsed, cap) : elapsed, over: cap != null && elapsed >= cap }
    case 'emom':
    case 'deathby': {
      const every = spec.intervalSec ?? 60
      const interval = Math.floor(elapsed / every)
      const intervals = spec.format === 'emom' ? (spec.rounds ?? null) : null
      const over = (intervals != null && interval >= intervals) || (cap != null && elapsed >= cap)
      const toNext = every - (elapsed % every)
      return { elapsed, display: toNext, over, interval, intervals, toNext }
    }
    case 'intervals': {
      const work = spec.workSec ?? 20
      const period = work + (spec.restSec ?? 0)
      const interval = Math.floor(elapsed / period)
      const within = elapsed % period
      const working = within < work
      const toNext = working ? work - within : period - within
      return { elapsed, display: toNext, over: cap != null && elapsed >= cap, interval, intervals: spec.rounds ?? 8, working, toNext }
    }
  }
}

// ── reading and writing times ──────────────────────────────────────────────

/** "4:05" → 245, "1:02:30" → 3750, "12" → 720 (a bare number is minutes); null if unreadable */
export function parseClock(text: string): number | null {
  const parts = text.trim().replace(/[.,]/g, ':').split(':')
  if (!parts.length || parts.some((p) => !/^\d{1,3}$/.test(p))) return null
  const n = parts.map(Number)
  if (n.length === 1) return n[0] > 0 ? n[0] * 60 : null
  if (n.slice(1).some((x) => x >= 60)) return null
  const seconds = n.reduce((total, x) => total * 60 + x, 0)
  return seconds > 0 && n.length <= 3 ? seconds : null
}

/** 245 → "4:05", 3750 → "1:02:30" */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** "21-15-9" → [21, 15, 9]; null when it isn't a scheme */
export function parseScheme(text: string): number[] | null {
  const parts = text.split(/[^0-9]+/).filter(Boolean).map(Number)
  return parts.length >= 2 && parts.every((n) => n > 0 && n <= 1000) ? parts : null
}

// ── the score a live run gives ─────────────────────────────────────────────

export interface ScoreDraft {
  /** How long it took */
  durationSec: number
  /** For time: finished before the cap */
  finished: boolean
  timeSec: number | null
  rounds: number | null
  reps: number | null
}

/**
 * What the clock already knows when a live run ends, to start the result form:
 * the time (for time), the rounds tapped (AMRAP, for time capped), the
 * intervals reached (EMOM, intervals, Death By). Reps past the last full
 * round only the athlete knows, so they're left to fill in.
 */
export function liveScore(spec: WodSpec, run: { startAt: number; roundTaps: number[]; endedAt: number }): ScoreDraft {
  const duration = Math.max(1, Math.round((run.endedAt - run.startAt) / 1000))
  const clock = clockAt(spec, run.startAt, run.endedAt)
  const taps = run.roundTaps.filter((at) => at <= run.endedAt).length
  switch (spec.format) {
    case 'amrap':
      return { durationSec: duration, finished: true, timeSec: null, rounds: taps, reps: null }
    case 'fortime': {
      // Capped when the clock ran out before the last round
      const capped = clock.over && taps < totalRounds(spec)
      return { durationSec: duration, finished: !capped, timeSec: capped ? null : duration, rounds: capped ? taps : null, reps: null }
    }
    case 'emom':
    case 'intervals': {
      // Ran to the end: all of them; stopped early: the ones finished (in a
      // rest, that interval's work is done)
      const all = clock.intervals ?? 0
      const done = clock.over ? all : Math.min(all, (clock.interval ?? 0) + (clock.working === false ? 1 : 0))
      return { durationSec: duration, finished: true, timeSec: null, rounds: done, reps: null }
    }
    case 'deathby':
      // The interval that was failed doesn't count; its reps are filled in
      return { durationSec: duration, finished: true, timeSec: null, rounds: clock.interval ?? 0, reps: null }
  }
}

/** A logged (not timed) WOD's starting point: the planned length, nothing scored yet */
export function blankScore(spec: WodSpec): ScoreDraft {
  return { durationSec: plannedSeconds(spec) ?? 0, finished: true, timeSec: null, rounds: null, reps: null }
}
