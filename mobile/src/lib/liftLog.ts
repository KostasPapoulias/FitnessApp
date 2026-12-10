/**
 * Logging a weightlifting session after training. Pure, testable in Node.
 *
 * A log is a list of cards. A card is one lift, or a complex (2–4 lifts done
 * as one set at one weight). Each card has rows of weight × reps × sets,
 * typed as "110x3x3" or "80% x 2 x 3", and every set in a row has a mark:
 * made, or missed (with why, and for a complex which part failed).
 *
 * The draft lives in useLiftLogStore; the server saves it in one request
 * (POST /weightlifting/log) and splits complexes into their parts.
 */
import type { Exercise } from '../types'
import type { Best, LogPayload, OverviewSession, WeightliftingSummary } from '../services/weightlifting.service'
import {
  complexBases, Feel, LiftBase, liftName, Max, MissReason, pctRef, Receive, roundLoad,
} from './weightlifting'

/** One set of a row */
export interface SetMark {
  /** Reps made (complexes: complexes made), 0..reps */
  made: number
  /** How it was caught, when not as the lift is planned ("caught in power") */
  receive: Receive | null
  miss: MissReason | null
  /** Complexes: the part that was missed */
  missPart: number | null
}

export interface LogRow {
  id: string
  weight: number
  /** Reps per set; for a complex, complexes per set (usually 1) */
  reps: number
  sets: number
  /** One per set, in order */
  marks: SetMark[]
}

export interface ComplexPart {
  exercise: Exercise
  reps: number
}

export interface LogLift {
  key: string
  /** A single lift… */
  exercise: Exercise | null
  /** …or a complex's parts, in order */
  parts: ComplexPart[] | null
  feel: Feel | null
  /** A complex's % base, when changed from the weakest part */
  base: LiftBase | null
  note: string
  /** Show the note field (it was asked for, or has text) */
  noteOpen: boolean
  rows: LogRow[]
}

// ── dates ────────────────────────────────────────────────────────────────

/** The athlete's local calendar day, YYYY-MM-DD */
export const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * When the session happened: today means now; an earlier day is taken as the
 * evening of that day (when most people train), in local time.
 */
export function sessionDateTime(day: string, now: Date): string {
  if (day === localDay(now)) return now.toISOString()
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 18, 0, 0).toISOString()
}

// ── cards ────────────────────────────────────────────────────────────────

/** Every exercise a card holds: the lift, or each part of a complex */
export const cardExercises = (l: LogLift): Exercise[] => (l.exercise ? [l.exercise] : (l.parts ?? []).map((p) => p.exercise))

/** "Clean + Front Squat + Jerk" */
export const complexName = (parts: { exercise: Exercise }[]) => parts.map((p) => liftName(p.exercise)).join(' + ')

/** "1+1+1" */
export const complexShape = (parts: { reps: number }[]) => parts.map((p) => p.reps).join('+')

export const cardName = (l: LogLift) => (l.exercise ? liftName(l.exercise) : complexName(l.parts ?? []))

/** A lift's own max: its best single, for lifts that don't use a base */
export const ownMax = (bests: Best[], exerciseId: string): Max | null => {
  const singles = bests.filter((b) => b.exerciseId === exerciseId && b.reps === 1)
  if (singles.length === 0) return null
  const top = singles.reduce((a, b) => (b.weight > a.weight ? b : a))
  return { weight: top.weight, source: top.source === 'record' ? 'record' : 'logged', date: top.date }
}

/** The max a card's % is read against, and what it is */
export interface CardMax {
  /** The base, or null for a lift's own max */
  base: LiftBase | null
  /** For own maxes: the lift */
  exerciseId: string | null
  max: Max | null
  /** Complexes: the bases it may use instead */
  options: LiftBase[]
}

export function cardMax(l: LogLift, summary: WeightliftingSummary | null): CardMax {
  const maxes = summary?.maxes ?? {}
  if (l.parts) {
    const { options, weakest } = complexBases(l.parts.map((p) => p.exercise), maxes)
    const base = l.base && options.includes(l.base) ? l.base : weakest
    return { base, exerciseId: null, max: base ? maxes[base] ?? null : null, options }
  }
  const ref = pctRef(l.exercise!)
  if (ref.kind === 'base') return { base: ref.base, exerciseId: null, max: maxes[ref.base] ?? null, options: [] }
  return { base: null, exerciseId: ref.exerciseId, max: ownMax(summary?.bests ?? [], ref.exerciseId), options: [] }
}

// ── typing a row ─────────────────────────────────────────────────────────

/** What was typed: a weight or a %, reps and sets */
export interface Entry {
  weight: number | null
  percent: number | null
  reps: number
  sets: number
}

/**
 * Read "110x3x3", "110 × 3", "75", "82,5x2" or "80%x2x3". Anything after the
 * weight is reps then sets (1 each when left out). Null when it isn't a row.
 */
export function parseEntry(text: string): Entry | null {
  const clean = text.trim().toLowerCase().replace(/[×*х]/g, 'x').replace(/,/g, '.').replace(/\s+/g, ' ')
  if (!clean) return null
  const parts = clean.split(/\s*x\s*|\s+/).filter(Boolean)
  if (parts.length === 0 || parts.length > 3) return null
  const head = parts[0]
  const isPct = head.endsWith('%')
  const num = Number(isPct ? head.slice(0, -1) : head)
  if (!Number.isFinite(num) || num <= 0) return null
  const reps = parts[1] !== undefined ? Number(parts[1]) : 1
  const sets = parts[2] !== undefined ? Number(parts[2]) : 1
  if (![reps, sets].every((n) => Number.isInteger(n) && n >= 1 && n <= 20)) return null
  if (isPct) return num > 150 ? null : { weight: null, percent: num, reps, sets }
  return num > 500 ? null : { weight: Math.round(num * 100) / 100, percent: null, reps, sets }
}

/** The weight an entry stands for: typed, or worked out from the max (null without one) */
export const entryWeight = (e: Entry, max: number | null): number | null =>
  e.weight ?? (e.percent != null && max ? roundLoad((max * e.percent) / 100, e.percent) : null)

/** "+2.5" on the keyboard bar: onto what's typed, else onto the last row */
export function bumpEntry(text: string, lastRow: LogRow | undefined, max: number | null): string {
  const e = parseEntry(text)
  const weight = e ? entryWeight(e, max) : null
  if (e && weight != null) return entryText(weight + 2.5, e.reps, e.sets)
  if (lastRow) return entryText(lastRow.weight + 2.5, lastRow.reps, 1)
  return text
}

/** "110x3x3"; reps and sets left out when 1 */
export const entryText = (weight: number, reps: number, sets: number) =>
  `${weight}${reps > 1 || sets > 1 ? `x${reps}` : ''}${sets > 1 ? `x${sets}` : ''}`

export const madeMark = (reps: number): SetMark => ({ made: reps, receive: null, miss: null, missPart: null })

/**
 * Add an entry to a card's rows. The same weight × reps as the last row is
 * more sets of it (logging set by set builds "75 × 1 × 3"); anything else is
 * a new row. Every new set is marked made.
 */
export function addEntry(rows: LogRow[], weight: number, reps: number, sets: number, id: string): LogRow[] {
  const last = rows[rows.length - 1]
  if (last && last.weight === weight && last.reps === reps) {
    const more = Math.min(20 - last.sets, sets)
    if (more <= 0) return rows
    return [...rows.slice(0, -1), { ...last, sets: last.sets + more, marks: [...last.marks, ...Array.from({ length: more }, () => madeMark(reps))] }]
  }
  return [...rows, { id, weight, reps, sets, marks: Array.from({ length: sets }, () => madeMark(reps)) }]
}

/** Change a row's weight, reps or sets, keeping its marks in step */
export function editRow(row: LogRow, patch: Partial<Pick<LogRow, 'weight' | 'reps' | 'sets'>>): LogRow {
  const next = { ...row, ...patch }
  next.weight = Math.max(0.5, Math.min(500, Math.round(next.weight * 100) / 100))
  next.reps = Math.max(1, Math.min(20, next.reps))
  next.sets = Math.max(1, Math.min(20, next.sets))
  const marks = Array.from({ length: next.sets }, (_, i) => row.marks[i] ?? madeMark(next.reps))
  // A set that was all made stays all made when reps change
  next.marks = marks.map((m) => (m.made >= row.reps ? { ...m, made: next.reps } : { ...m, made: Math.min(m.made, next.reps) }))
  return next
}

/** Set one set's mark; a made set drops its miss details */
export function markSet(row: LogRow, index: number, patch: Partial<SetMark>): LogRow {
  const marks = row.marks.map((m, i) => {
    if (i !== index) return m
    const next = { ...m, ...patch }
    next.made = Math.max(0, Math.min(row.reps, next.made))
    if (next.made >= row.reps) return { ...next, miss: null, missPart: null }
    return next
  })
  return { ...row, marks }
}

// ── numbers ──────────────────────────────────────────────────────────────

/** Reps in one set of a card: a complex counts every part */
export const repsPerSet = (l: Pick<LogLift, 'parts'>, row: Pick<LogRow, 'reps'>) =>
  row.reps * (l.parts ? l.parts.reduce((n, p) => n + p.reps, 0) : 1)

/** % of the max, rounded; null without one */
export const pctOf = (weight: number, max: number | null | undefined) => (max ? Math.round((weight / max) * 100) : null)

export interface LogStats {
  lifts: number
  reps: number
  /** Reps at 80% of the max or more (cards without a max don't count) */
  heavy: number
  /** Average % over reps that have a max */
  avgIntensity: number | null
  /** kg moved: weight × reps */
  tonnage: number
}

export function logStats(lifts: LogLift[], maxOf: (l: LogLift) => number | null): LogStats {
  let reps = 0
  let heavy = 0
  let tonnage = 0
  let pctSum = 0
  let pctReps = 0
  for (const l of lifts) {
    const max = maxOf(l)
    for (const r of l.rows) {
      const n = repsPerSet(l, r) * r.sets
      reps += n
      tonnage += n * r.weight
      if (max) {
        const pct = (r.weight / max) * 100
        pctSum += pct * n
        pctReps += n
        if (pct >= 80) heavy += n
      }
    }
  }
  return {
    lifts: lifts.filter((l) => l.rows.length > 0).length,
    reps,
    heavy,
    avgIntensity: pctReps > 0 ? Math.round(pctSum / pctReps) : null,
    tonnage: Math.round(tonnage),
  }
}

const FEEL_RPE: Record<Feel, number> = { easy: 5, good: 6, solid: 7, hard: 8, max: 9.5 }

/**
 * A session RPE from how the lifts felt: the hardest lift, since that's what
 * the session is remembered by. Null when no lift is marked.
 */
export function suggestedRpe(lifts: LogLift[]): number | null {
  const felt = lifts.map((l) => l.feel).filter((f): f is Feel => f != null)
  if (felt.length === 0) return null
  return Math.max(...felt.map((f) => FEEL_RPE[f]))
}

// ── last time ────────────────────────────────────────────────────────────

/** Sets merged into rows: equal weight × reps in a row become one row of N sets */
export function setsToRows(sets: { weight: number; reps: number }[]): { weight: number; reps: number; sets: number }[] {
  const out: { weight: number; reps: number; sets: number }[] = []
  for (const s of sets) {
    const last = out[out.length - 1]
    if (last && last.weight === s.weight && last.reps === s.reps) last.sets++
    else out.push({ weight: s.weight, reps: s.reps, sets: 1 })
  }
  return out
}

/** "70×1×3" (sets left out when 1) */
export const rowText = (r: { weight: number; reps: number; sets: number }) =>
  `${r.weight}×${r.reps}${r.sets > 1 ? `×${r.sets}` : ''}`

/**
 * The last session with this card: the same lift on its own, or a complex of
 * the same parts. Its date and rows. Null when it was never logged.
 */
export function lastTime(l: LogLift, overview: OverviewSession[] | null, before?: string): {
  date: string
  rows: { weight: number; reps: number; sets: number }[]
} | null {
  if (!overview) return null
  const partIds = l.parts?.map((p) => p.exercise.id).join(',')
  for (const s of overview) {
    if (before && s.date.slice(0, 10) >= before) continue
    if (l.exercise) {
      const lift = s.lifts.find((x) => x.exerciseId === l.exercise!.id && !x.complex)
      if (lift) return { date: s.date, rows: setsToRows(lift.sets) }
    } else {
      const first = s.lifts.find((x) => x.complex && x.complex.parts.map((p) => p.exerciseId).join(',') === partIds)
      if (first) {
        // The first part's sets are the complex's sets; its reps are part reps × complexes
        const partReps = first.complex!.parts[0].reps
        return { date: s.date, rows: setsToRows(first.sets.map((x) => ({ weight: x.weight, reps: Math.max(1, Math.round(x.reps / partReps)) }))) }
      }
    }
  }
  return null
}

// ── saving ───────────────────────────────────────────────────────────────

/** The body of POST /weightlifting/log; cards with no rows are left out */
export function toLogPayload(
  day: string,
  lifts: LogLift[],
  now: Date,
  session: { rpe: number | null; bodyweight: number | null; note: string },
  maxOf: (l: LogLift) => number | null,
): LogPayload {
  return {
    dateTime: sessionDateTime(day, now),
    rpe: session.rpe,
    bodyweight: session.bodyweight,
    note: session.note.trim() || null,
    lifts: lifts
      .filter((l) => l.rows.length > 0)
      .map((l) => ({
        ...(l.exercise
          ? { exerciseId: l.exercise.id }
          : { complex: { parts: l.parts!.map((p) => ({ exerciseId: p.exercise.id, reps: p.reps })) } }),
        feel: l.feel,
        maxKg: maxOf(l),
        note: l.note.trim() || null,
        rows: l.rows.map((r) => ({
          weight: r.weight,
          reps: r.reps,
          sets: r.sets,
          marks: r.marks.map((m) => ({
            made: m.made,
            receive: m.receive,
            miss: m.made < r.reps ? m.miss : null,
            missPart: l.parts && m.made < r.reps ? (m.missPart ?? l.parts.length - 1) : null,
          })),
        })),
      })),
  }
}

/** Sets in the log */
export const totalSets = (lifts: LogLift[]) => lifts.reduce((n, l) => n + l.rows.reduce((m, r) => m + r.sets, 0), 0)
