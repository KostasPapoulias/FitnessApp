/**
 * The numbers behind the weightlifting home and a lift's detail screen, from
 * logged sessions. Pure, testable in Node: screens pass in what the server
 * sent (the overview, a lift's history) and the current maxes.
 *
 * "% of max" always uses the max a session was logged against when it was
 * stored, so an old 75% stays 75% after the max goes up; older sessions
 * without one fall back to the current max.
 */
import type { LiftHistory, OverviewSession } from '../services/weightlifting.service'
import type { Feel } from './weightlifting'
import { setsToRows } from './liftLog'

const DAY = 24 * 3600 * 1000

/** Monday 00:00 of the week `now` is in (local time) */
export const weekStart = (now: Date) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}

/** Sessions, reps and reps at ≥ 80% since Monday */
export function thisWeek(sessions: OverviewSession[], now: Date, currentMax: (exerciseId: string) => number | null) {
  const from = weekStart(now).getTime()
  const week = sessions.filter((s) => Date.parse(s.date) >= from)
  let reps = 0
  let heavy = 0
  for (const s of week) {
    // A complex is stored as each part; count every part's reps
    for (const l of s.lifts) {
      const max = l.maxKg ?? currentMax(l.exerciseId)
      for (const set of l.sets) {
        reps += set.reps
        if (max && set.weight / max >= 0.8) heavy += set.reps
      }
    }
  }
  return { sessions: week.length, reps, heavy }
}

/** A set's top: the heaviest made set, else the heaviest tried */
export const topSet = (sets: { weight: number; reps: number; madeReps: number }[]) => {
  const made = sets.filter((s) => s.madeReps > 0)
  const pool = made.length ? made : sets
  return pool.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps) ? b : a))
}

export interface LiftLine {
  exerciseId: string
  /** The last session's top set */
  top: { weight: number; reps: number }
  /** Its % of the max at the time, or null */
  pct: number | null
  lastDate: string
  /** Top-set % (or kg without a max) of the last 8 sessions, oldest first */
  trend: number[]
}

/** Every lift trained in the overview, most recently trained first */
export function liftLines(sessions: OverviewSession[], currentMax: (exerciseId: string) => number | null): LiftLine[] {
  const byLift = new Map<string, { date: string; top: { weight: number; reps: number }; max: number | null }[]>()
  for (const s of sessions) {
    for (const l of s.lifts) {
      if (l.sets.length === 0) continue
      const list = byLift.get(l.exerciseId) ?? []
      // One entry per session (a lift done twice in a session: its heaviest)
      const top = topSet(l.sets)
      const prev = list.find((x) => x.date === s.date)
      if (prev) {
        if (top.weight > prev.top.weight) prev.top = top
      } else {
        list.push({ date: s.date, top, max: l.maxKg ?? currentMax(l.exerciseId) })
      }
      byLift.set(l.exerciseId, list)
    }
  }
  return [...byLift.entries()]
    .map(([exerciseId, list]) => {
      // Newest first in the overview
      const last = list[0]
      const trend = list.slice(0, 8).reverse().map((x) => (x.max ? Math.round((x.top.weight / x.max) * 100) : x.top.weight))
      return {
        exerciseId,
        top: { weight: last.top.weight, reps: last.top.reps },
        pct: last.max ? Math.round((last.top.weight / last.max) * 100) : null,
        lastDate: last.date,
        trend,
      }
    })
    .sort((a, b) => Date.parse(b.lastDate) - Date.parse(a.lastDate))
}

/** "today", "2d", "3w": how long ago, in days or weeks */
export const daysAgo = (date: string, now: Date) => {
  const a = new Date(date)
  const days = Math.round(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()) / DAY,
  )
  return days
}

/**
 * A session's card on the home: each lift (complexes once, by their parts)
 * with its heaviest row, "75×1×3".
 */
export function sessionLines(s: OverviewSession) {
  const out: { exerciseIds: string[]; row: { weight: number; reps: number; sets: number } }[] = []
  const seenComplex = new Set<string>()
  for (const l of s.lifts) {
    if (l.complex) {
      if (seenComplex.has(l.complex.id)) continue
      seenComplex.add(l.complex.id)
      const reps = l.complex.parts[0].reps
      const rows = setsToRows(l.sets.map((x) => ({ weight: x.weight, reps: Math.max(1, Math.round(x.reps / reps)) })))
      out.push({ exerciseIds: l.complex.parts.map((p) => p.exerciseId), row: heaviestRow(rows) })
    } else {
      out.push({ exerciseIds: [l.exerciseId], row: heaviestRow(setsToRows(l.sets)) })
    }
  }
  return out
}

const heaviestRow = (rows: { weight: number; reps: number; sets: number }[]) =>
  rows.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.sets > a.sets) ? b : a))

/**
 * A max's change for its card: "+2 since Sep" when it went up from an
 * earlier point, else just when it was set.
 */
export function maxDelta(points: { weight: number; date: string | null }[] | undefined) {
  if (!points || points.length === 0) return null
  const last = points[points.length - 1]
  const prev = points.length > 1 ? points[points.length - 2] : null
  if (prev && last.weight !== prev.weight) {
    return { delta: Math.round((last.weight - prev.weight) * 10) / 10, since: prev.date }
  }
  return { delta: 0, since: last.date }
}

// ── one lift's detail ────────────────────────────────────────────────────

export type Range = '4W' | '12W' | '6M' | '1Y' | 'All'
export const RANGES: Range[] = ['4W', '12W', '6M', '1Y', 'All']
const RANGE_DAYS: Record<Range, number | null> = { '4W': 28, '12W': 84, '6M': 182, '1Y': 365, All: null }

export type HistorySession = LiftHistory['sessions'][number]

/** Sessions in the range, oldest first */
export function inRange(sessions: HistorySession[], range: Range, now: Date): HistorySession[] {
  const days = RANGE_DAYS[range]
  const from = days == null ? -Infinity : now.getTime() - days * DAY
  return sessions.filter((s) => Date.parse(s.date) >= from).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
}

/** The max a session's % is read against: stored, else today's */
export const sessionMax = (s: HistorySession, current: number | null) => s.maxKg ?? current

// ── per session and per week ─────────────────────────────────────────────

/**
 * One session of one lift in numbers, the way a coach reads a log:
 *   top      the heaviest made set (else the heaviest tried)
 *   topPct   its % of the max at the time
 *   avgPct   average intensity: the mean weight of every rep tried, as % of
 *            the max (warm-ups included, so it's the whole session's load)
 *   reps     lifts tried (NL, "number of lifts"); made of them
 *   tonnage  kg × reps made
 *   prs      the bests this session set, heaviest per rep count and receive
 *            (a snatch caught in power is its own best, so it says so)
 */
export interface SessionNumbers {
  max: number | null
  top: { weight: number; reps: number }
  topPct: number | null
  avgPct: number | null
  reps: number
  made: number
  missed: number
  tonnage: number
  prs: { reps: number; weight: number; previous: number | null; receive: string | null }[]
}

export function sessionNumbers(s: HistorySession, current: number | null): SessionNumbers {
  const max = sessionMax(s, current)
  const top = topSet(s.sets)
  let reps = 0
  let made = 0
  let missed = 0
  let tonnage = 0
  let kgReps = 0
  const prs = new Map<string, SessionNumbers['prs'][number]>()
  for (const set of s.sets) {
    reps += set.reps
    made += set.madeReps
    if (set.madeReps < set.reps) missed++
    tonnage += set.weight * set.madeReps
    kgReps += set.weight * set.reps
    for (const pr of set.prs ?? []) {
      const key = `${pr.reps}|${set.receive ?? ''}`
      const had = prs.get(key)
      if (!had || set.weight > had.weight) {
        prs.set(key, { reps: pr.reps, weight: set.weight, previous: had?.previous ?? pr.previous, receive: set.receive })
      }
    }
  }
  return {
    max,
    top: { weight: top.weight, reps: top.reps },
    topPct: max ? Math.round((top.weight / max) * 100) : null,
    avgPct: max && reps ? Math.round((kgReps / reps / max) * 100) : null,
    reps,
    made,
    missed,
    tonnage: Math.round(tonnage),
    prs: [...prs.values()].sort((a, b) => a.reps - b.reps),
  }
}

/** One week of one lift: reps by band, and the numbers above summed or averaged */
export interface WeekNumbers {
  /** Monday 00:00, ms */
  week: number
  sessions: number
  /** Reps in four bands of the max: <70, 70–79, 80–89, 90+ */
  bands: [number, number, number, number]
  reps: number
  tonnage: number
  /** Rep-weighted average intensity, % (null without a max) */
  avgPct: number | null
  /** The week's heaviest made set, kg and % */
  topKg: number | null
  topPct: number | null
  /** Reps at ≥ 85%: made of tried */
  heavy: { made: number; tried: number }
}

/** Every week from the first session to the last, empty weeks included so gaps show */
export function weeklyNumbers(sessions: HistorySession[], current: number | null): WeekNumbers[] {
  const weeks = new Map<number, WeekNumbers & { pctReps: number; pctSum: number }>()
  for (const s of sessions) {
    const max = sessionMax(s, current)
    const key = weekStart(new Date(s.date)).getTime()
    const w = weeks.get(key) ?? {
      week: key, sessions: 0, bands: [0, 0, 0, 0] as WeekNumbers['bands'], reps: 0, tonnage: 0,
      avgPct: null, topKg: null, topPct: null, heavy: { made: 0, tried: 0 }, pctReps: 0, pctSum: 0,
    }
    w.sessions++
    for (const set of s.sets) {
      w.reps += set.reps
      w.tonnage += set.weight * set.madeReps
      if (set.madeReps > 0 && (w.topKg == null || set.weight > w.topKg)) {
        w.topKg = set.weight
        w.topPct = max ? Math.round((set.weight / max) * 100) : null
      }
      if (!max) continue
      const pct = (set.weight / max) * 100
      w.bands[pct < 70 ? 0 : pct < 80 ? 1 : pct < 90 ? 2 : 3] += set.reps
      w.pctReps += set.reps
      w.pctSum += pct * set.reps
      if (pct >= 85) {
        w.heavy.tried += set.reps
        w.heavy.made += set.madeReps
      }
    }
    weeks.set(key, w)
  }
  const keys = [...weeks.keys()].sort((a, b) => a - b)
  if (keys.length === 0) return []
  const out: WeekNumbers[] = []
  for (let k = keys[0]; k <= keys[keys.length - 1] + DAY; k += 7 * DAY) {
    // DST shifts the hour; match the week by its Monday's date
    const hit = keys.find((x) => Math.abs(x - k) < DAY)
    if (hit != null) {
      const { pctReps, pctSum, ...w } = weeks.get(hit)!
      out.push({ ...w, tonnage: Math.round(w.tonnage), avgPct: pctReps ? Math.round(pctSum / pctReps) : null })
    } else if (k < keys[keys.length - 1]) {
      out.push({
        week: k, sessions: 0, bands: [0, 0, 0, 0], reps: 0, tonnage: 0, avgPct: null, topKg: null, topPct: null,
        heavy: { made: 0, tried: 0 },
      })
    }
  }
  return out
}

/**
 * The last 4 weeks against the 4 before: is the lift going up? Heaviest
 * made set, average intensity, reps, tonnage, make rate at ≥ 85%, sessions.
 */
export interface PeriodNumbers {
  sessions: number
  topKg: number | null
  avgPct: number | null
  reps: number
  tonnage: number
  makeRate: number | null
}

export function comparePeriods(sessions: HistorySession[], current: number | null, now: Date, days = 28) {
  const end = now.getTime()
  const period = (from: number, to: number): PeriodNumbers => {
    let topKg: number | null = null
    let reps = 0
    let tonnage = 0
    let pctReps = 0
    let pctSum = 0
    let tried = 0
    let made = 0
    let count = 0
    for (const s of sessions) {
      const at = Date.parse(s.date)
      if (at < from || at >= to) continue
      count++
      const max = sessionMax(s, current)
      for (const set of s.sets) {
        reps += set.reps
        tonnage += set.weight * set.madeReps
        if (set.madeReps > 0 && (topKg == null || set.weight > topKg)) topKg = set.weight
        if (!max) continue
        const pct = (set.weight / max) * 100
        pctReps += set.reps
        pctSum += pct * set.reps
        if (pct >= 85) {
          tried += set.reps
          made += set.madeReps
        }
      }
    }
    return {
      sessions: count,
      topKg,
      avgPct: pctReps ? Math.round(pctSum / pctReps) : null,
      reps,
      tonnage: Math.round(tonnage),
      makeRate: tried ? Math.round((made / tried) * 100) : null,
    }
  }
  return {
    recent: period(end - days * DAY, end + DAY),
    before: period(end - 2 * days * DAY, end - days * DAY),
  }
}

/**
 * Where the max a session was read against changed, oldest first: the % chart
 * marks these on its 100% line, since 100% means "the max at the time".
 */
export function maxChanges(sessions: HistorySession[]): { sessionId: string; date: string; from: number | null; to: number }[] {
  const out: { sessionId: string; date: string; from: number | null; to: number }[] = []
  let last: number | null = null
  for (const s of sessions) {
    if (s.maxKg == null) continue
    if (s.maxKg !== last) out.push({ sessionId: s.sessionId, date: s.date, from: last, to: s.maxKg })
    last = s.maxKg
  }
  return out
}

/** The bests this lift set over time, newest first (heaviest per rep count per session) */
export function prTimeline(sessions: HistorySession[], current: number | null) {
  const out: { sessionId: string; date: string; reps: number; weight: number; previous: number | null; receive: string | null; pct: number | null }[] = []
  for (const s of sessions) {
    const n = sessionNumbers(s, current)
    for (const pr of n.prs) out.push({ sessionId: s.sessionId, date: s.date, ...pr, pct: n.max ? Math.round((pr.weight / n.max) * 100) : null })
  }
  return out.sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || a.reps - b.reps)
}

const FEEL_ORDER: Feel[] = ['easy', 'good', 'solid', 'hard', 'max']

export interface DetailStats {
  /** Reps made at ≥ 85%, of those tried */
  makeRate: { made: number; tried: number } | null
  /** Reps at ≥ 80% in the last 4 weeks */
  heavy4w: number
  heaviest: { weight: number; pct: number | null; date: string } | null
  /** How 80–89% felt, earlier vs lately (needs two marked sessions there) */
  feelTrend: { from: Feel; to: Feel; direction: 'easier' | 'harder' | 'same' } | null
}

export function detailStats(sessions: HistorySession[], current: number | null, now: Date): DetailStats {
  let tried = 0
  let made = 0
  let heavy4w = 0
  let heaviest: DetailStats['heaviest'] = null
  const feltHeavy: Feel[] = []
  const fourWeeks = now.getTime() - 28 * DAY
  for (const s of sessions) {
    const max = sessionMax(s, current)
    let topPct = 0
    for (const set of s.sets) {
      const pct = max ? (set.weight / max) * 100 : null
      if (pct != null && pct >= 85) {
        tried += set.reps
        made += set.madeReps
      }
      if (pct != null && pct >= 80 && Date.parse(s.date) >= fourWeeks) heavy4w += set.reps
      if (set.madeReps > 0 && (!heaviest || set.weight > heaviest.weight)) {
        heaviest = { weight: set.weight, pct: pct != null ? Math.round(pct) : null, date: s.date }
      }
      if (pct != null && set.madeReps > 0) topPct = Math.max(topPct, pct)
    }
    if (s.feel && topPct >= 80 && topPct < 90) feltHeavy.push(s.feel)
  }
  let feelTrend: DetailStats['feelTrend'] = null
  if (feltHeavy.length >= 2) {
    const half = Math.floor(feltHeavy.length / 2)
    const avg = (list: Feel[]) => list.reduce((n, f) => n + FEEL_ORDER.indexOf(f), 0) / list.length
    const a = avg(feltHeavy.slice(0, half))
    const b = avg(feltHeavy.slice(half))
    feelTrend = {
      from: FEEL_ORDER[Math.round(a)],
      to: FEEL_ORDER[Math.round(b)],
      direction: b < a - 0.25 ? 'easier' : b > a + 0.25 ? 'harder' : 'same',
    }
  }
  return { makeRate: tried > 0 ? { made, tried } : null, heavy4w, heaviest, feelTrend }
}

/** "50 · 60 · 70×1×2 · 75×1×3": a single set shows just its weight */
export const historyLine = (sets: { weight: number; reps: number }[]) =>
  setsToRows(sets)
    .map((r) => (r.reps === 1 && r.sets === 1 ? `${r.weight}` : `${r.weight}×${r.reps}${r.sets > 1 ? `×${r.sets}` : ''}`))
    .join(' · ')

/** The same line in % of the max: "70% · 80%×2×3"; falls back to kg without a max */
export const historyLinePct = (sets: { weight: number; reps: number }[], max: number | null) =>
  max
    ? setsToRows(sets)
        .map((r) => {
          const pct = `${Math.round((r.weight / max) * 100)}%`
          return r.reps === 1 && r.sets === 1 ? pct : `${pct}×${r.reps}${r.sets > 1 ? `×${r.sets}` : ''}`
        })
        .join(' · ')
    : historyLine(sets)

/** "1.2 t" from 1 240 kg; under a tonne stays in kg. `num` formats the decimal (7,5 in Greek). */
export const fmtTonnage = (kg: number, num: (v: number, digits: number) => string = (v, d) => v.toFixed(d)) =>
  kg >= 1000 ? `${num(kg / 1000, kg >= 10000 ? 0 : 1)} t` : `${Math.round(kg)} kg`
