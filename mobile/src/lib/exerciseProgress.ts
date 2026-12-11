import { E1rmPoint, ExerciseHistoryEntry } from '../types'

/**
 * The numbers behind the Progress detail sheet (one strength exercise):
 * pure functions over the e1RM series and the recent sessions, so the screen
 * only lays them out.
 */

export const RANGES = ['3m', '6m', '1y', 'all'] as const
export type Range = typeof RANGES[number]

const RANGE_DAYS: Record<Range, number> = { '3m': 91, '6m': 182, '1y': 365, all: Infinity }
const DAY = 24 * 3600 * 1000

/** The items dated inside the range, counting back from `now` */
export const inRange = <T>(items: T[], at: (item: T) => string, range: Range, now: number): T[] =>
  range === 'all' ? items : items.filter((i) => now - Date.parse(at(i)) <= RANGE_DAYS[range] * DAY)

export interface RangeStats {
  sessions: number
  /** Sessions per week over the span trained (first to last, at least a week) */
  perWeek: number
  /** Last e1RM minus the first in the range (kg), null with one point */
  change: number | null
  changePct: number | null
  best: E1rmPoint | null
  prs: number
}

export const rangeStats = (points: E1rmPoint[]): RangeStats => {
  if (points.length === 0) return { sessions: 0, perWeek: 0, change: null, changePct: null, best: null, prs: 0 }
  const first = points[0]
  const last = points[points.length - 1]
  const weeks = Math.max((Date.parse(last.at) - Date.parse(first.at)) / (7 * DAY), 1)
  const best = points.reduce((b, p) => (p.e1rm > b.e1rm ? p : b), first)
  const change = points.length > 1 ? Math.round((last.e1rm - first.e1rm) * 10) / 10 : null
  return {
    sessions: points.length,
    perWeek: Math.round((points.length / weeks) * 10) / 10,
    change,
    changePct: change != null && first.e1rm > 0 ? Math.round((change / first.e1rm) * 1000) / 10 : null,
    best,
    prs: points.filter((p) => p.isPr).length,
  }
}

export const REP_COUNTS = [1, 2, 3, 5, 8, 10] as const

export interface RepMax {
  reps: number
  /** The heaviest weight actually done for at least this many reps */
  done: { weight: number; reps: number; at: string } | null
  /** What the best e1RM says you could do for exactly this many (Epley, all out) */
  estimate: number | null
}

/** Round to the nearest 0.5 kg (what plates allow on most bars) */
const half = (kg: number) => Math.round(kg * 2) / 2

/**
 * Best weight per rep count. "Done" reads the sets themselves (a 100 × 6
 * counts as a 5RM of 100); "estimate" inverts the same Epley formula the
 * server uses for e1RM, at full effort: weight = e1RM / (1 + reps / 30).
 */
export const repMaxes = (entries: ExerciseHistoryEntry[], bestE1rm: number | null): RepMax[] =>
  REP_COUNTS.map((n) => {
    let done: RepMax['done'] = null
    for (const entry of entries) {
      for (const set of entry.sets) {
        if (set.weight == null || set.reps == null || set.reps < n) continue
        if (!done || set.weight > done.weight) done = { weight: set.weight, reps: set.reps, at: entry.dateTime }
      }
    }
    return { reps: n, done, estimate: bestE1rm ? half(bestE1rm / (1 + n / 30)) : null }
  })

/** A session's heaviest set (kg) and how many sets and reps it had */
export const sessionTop = (entry: ExerciseHistoryEntry) => {
  let reps = 0
  for (const s of entry.sets) reps += s.reps ?? 0
  return { top: entry.topWeight, sets: entry.sets.length, reps }
}

/**
 * The sets as a short line: equal sets in a row are grouped (weight × reps × sets): "100×5×3, 105×3".
 * Holds and timed sets show their seconds.
 */
export const setsLine = (entry: ExerciseHistoryEntry): string => {
  const parts: { label: string; count: number }[] = []
  for (const s of entry.sets) {
    const label =
      s.weight != null && s.reps != null ? `${s.weight}×${s.reps}`
        : s.reps != null ? `×${s.reps}`
          : s.timeSec != null ? `${s.timeSec}s`
            : '—'
    const last = parts[parts.length - 1]
    if (last && last.label === label) last.count++
    else parts.push({ label, count: 1 })
  }
  return parts.map((p) => (p.count > 1 ? `${p.label}×${p.count}` : p.label)).join(', ')
}
