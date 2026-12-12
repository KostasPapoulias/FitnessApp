/**
 * WODs: the rules, pure (no database), so they're unit-tested.
 *
 * A WOD is a spec (format, timing, movements) and, once done, ONE result: a
 * time, or rounds + reps, plus how it felt. Sets aren't logged one by one.
 * Fatigue still needs per-movement work, so a result is also written as one
 * SetWOD row per movement (`wodSetWrites`), which session-scoring already
 * scores as a whole metcon and splits across the movements.
 *
 * Formats:
 *   amrap      as many rounds as possible in `capSec`              score: rounds + reps
 *   fortime    `rounds` rounds (or a rep `scheme`), optional cap   score: time, or rounds + reps when capped
 *   emom       every `intervalSec`, for `rounds` intervals          score: intervals completed
 *              (`alternate`: one movement per interval, in turn)
 *   intervals  `workSec` on / `restSec` off × `rounds` (Tabata 20/10 × 8)   score: intervals completed (+ reps)
 *   deathby    every `intervalSec`, the reps go up by one each interval until failed
 *              score: intervals completed + reps in the failed one
 */

export const WOD_FORMATS = ['amrap', 'fortime', 'emom', 'intervals', 'deathby'] as const
export type WodFormat = (typeof WOD_FORMATS)[number]

export const WOD_SOURCES = ['manual', 'photo', 'coach'] as const
export const WOD_MODES = ['live', 'logged'] as const

/** Board photo formats the scan accepts */
export const BOARD_MIME = ['image/jpeg', 'image/png'] as const

/** The lifting log's five feels, so a WOD rates the same way */
export const WOD_FEELS = ['easy', 'good', 'solid', 'hard', 'max'] as const
export type WodFeel = (typeof WOD_FEELS)[number]

/** A feel as RPE, for fatigue (the same values the lifting log uses) */
export const FEEL_RPE: Record<WodFeel, number> = { easy: 5, good: 6, solid: 7, hard: 8, max: 9.5 }

export interface WodMovement {
  /** A catalogue (or the athlete's own) exercise; null = a text line, no fatigue */
  exerciseId?: string | null
  name: string
  /** Per round (EMOM: per interval). Ignored when the spec has a `scheme`, and by Death By */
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
  /** Reps per round for every movement, e.g. [21, 15, 9]; sets the number of rounds */
  scheme?: number[] | null
  intervalSec?: number | null
  workSec?: number | null
  restSec?: number | null
  alternate?: boolean | null
  movements: WodMovement[]
}

export interface WodScore {
  timeSec?: number | null
  rounds?: number | null
  reps?: number | null
  /** For time: false when the cap came first */
  finished?: boolean | null
}

/**
 * Fill each format's defaults and drop the fields it doesn't use, so what's
 * stored is exactly what the format means.
 */
export function normalizeSpec(spec: WodSpec): WodSpec {
  const movements = spec.movements.map((m) => ({
    exerciseId: m.exerciseId || null,
    name: m.name.trim(),
    reps: m.reps ?? null,
    weightKg: m.weightKg || null,
    distanceM: m.distanceM || null,
    calories: m.calories || null,
    seconds: m.seconds || null,
    note: m.note?.trim() || null,
  }))
  const scheme = spec.scheme?.length ? spec.scheme : null
  switch (spec.format) {
    case 'amrap':
      return { format: 'amrap', capSec: spec.capSec ?? null, movements }
    case 'fortime':
      return { format: 'fortime', capSec: spec.capSec ?? null, rounds: scheme ? scheme.length : (spec.rounds ?? 1), scheme, movements }
    case 'emom':
      return { format: 'emom', intervalSec: spec.intervalSec ?? 60, rounds: spec.rounds ?? null, alternate: spec.alternate ?? false, movements }
    case 'intervals':
      return { format: 'intervals', workSec: spec.workSec ?? 20, restSec: spec.restSec ?? 10, rounds: spec.rounds ?? 8, movements }
    case 'deathby':
      return { format: 'deathby', intervalSec: spec.intervalSec ?? 60, capSec: spec.capSec ?? null, movements }
  }
}

/** What a spec must have to be done; null when it's complete. English messages, translated by the server. */
export function checkSpec(spec: WodSpec): string | null {
  if (!spec.movements.length) return 'A WOD needs at least one movement.'
  if (spec.format === 'amrap' && !spec.capSec) return 'An AMRAP needs a time cap.'
  if (spec.format === 'emom' && !spec.rounds) return 'An EMOM needs a number of intervals.'
  return null
}

/** The score a format must have; null when it has it */
export function checkScore(format: WodFormat, score: WodScore): string | null {
  if (format === 'fortime' && score.finished !== false) {
    return score.timeSec ? null : 'A finished for-time WOD needs its time.'
  }
  return score.rounds != null ? null : 'This WOD needs the rounds completed.'
}

/** Reps in one full round, every movement together (calories count as reps) */
export const roundReps = (spec: WodSpec, round = 0): number =>
  spec.movements.reduce((n, m) => n + (spec.scheme?.[round] ?? m.reps ?? m.calories ?? 0), 0)

/** The time the WOD lasts when nothing ends it early: the cap, or its intervals */
export function plannedSeconds(spec: WodSpec): number | null {
  switch (spec.format) {
    case 'amrap':
      return spec.capSec ?? null
    case 'fortime':
      return spec.capSec ?? null
    case 'emom':
      return spec.rounds && spec.intervalSec ? spec.rounds * spec.intervalSec : null
    case 'intervals':
      return spec.rounds ? spec.rounds * ((spec.workSec ?? 0) + (spec.restSec ?? 0)) : null
    case 'deathby':
      return spec.capSec ?? null
  }
}

/**
 * Better first: > 0 when `a` beats `b`. For time: finishing beats being
 * capped, then the faster time; capped, more work wins. Everything else:
 * more rounds, then more reps.
 */
export function compareScores(format: WodFormat, a: WodScore, b: WodScore): number {
  if (format === 'fortime') {
    const fa = a.finished !== false
    const fb = b.finished !== false
    if (fa !== fb) return fa ? 1 : -1
    if (fa) return (b.timeSec ?? Infinity) - (a.timeSec ?? Infinity)
  }
  return (a.rounds ?? 0) - (b.rounds ?? 0) || (a.reps ?? 0) - (b.reps ?? 0)
}

export interface WodSetWrite {
  exerciseId: string
  /** Per round, so reps × rounds is this movement's share of the work */
  reps: number | null
  rounds: number
  weight: number | null
  distanceKm: number | null
  time: number
}

/**
 * One SetWOD row per catalogue movement, as fatigue reads them: every row
 * carries the WOD's clock and the rounds done, and `reps` is sized so
 * reps × rounds is the movement's real total. Text-only movements have no
 * exercise, so no row (and no fatigue).
 */
export function wodSetWrites(spec: WodSpec, score: WodScore, durationSec: number): WodSetWrite[] {
  const n = spec.movements.length
  const perRound = (m: WodMovement) => m.reps ?? m.calories ?? null

  // Rounds done, and each movement's total reps
  let rounds: number
  let totalFor: (m: WodMovement, i: number) => number | null
  switch (spec.format) {
    case 'fortime': {
      const planned = spec.rounds ?? 1
      if (score.finished !== false) {
        rounds = planned
      } else {
        const full = Math.min(score.rounds ?? 0, planned)
        const next = roundReps(spec, full)
        rounds = full + (next > 0 ? Math.min(1, (score.reps ?? 0) / next) : 0)
      }
      totalFor = (m) => {
        if (spec.scheme) {
          const done = spec.scheme.slice(0, Math.floor(rounds)).reduce((a, b) => a + b, 0)
          const partial = (rounds % 1) * (spec.scheme[Math.floor(rounds)] ?? 0)
          return Math.round(done + partial)
        }
        const r = perRound(m)
        return r == null ? null : Math.round(r * rounds)
      }
      break
    }
    case 'amrap': {
      const full = score.rounds ?? 0
      const per = roundReps(spec)
      rounds = full + (per > 0 ? Math.min(1, (score.reps ?? 0) / per) : 0)
      totalFor = (m) => (perRound(m) == null ? null : Math.round(perRound(m)! * rounds))
      break
    }
    case 'emom': {
      rounds = score.rounds ?? 0
      // Alternating: movement i is done in intervals i, i + n, i + 2n…
      const timesDone = (i: number) => (spec.alternate ? Math.floor((rounds - i - 1) / n) + 1 : rounds)
      totalFor = (m, i) => (perRound(m) == null ? null : perRound(m)! * Math.max(0, timesDone(i)))
      break
    }
    case 'intervals': {
      rounds = score.rounds ?? 0
      // Reps per interval aren't known in advance; the score's reps are the total if given
      totalFor = (m) => (perRound(m) != null ? perRound(m)! * rounds : score.reps ? Math.round(score.reps / n) : null)
      break
    }
    case 'deathby': {
      // Interval k asks for k reps of each movement; the failed one adds its extra reps
      rounds = score.rounds ?? 0
      const ladder = (rounds * (rounds + 1)) / 2
      totalFor = () => ladder + Math.round((score.reps ?? 0) / n)
      break
    }
  }

  return spec.movements.flatMap((m, i) => {
    if (!m.exerciseId) return []
    const total = totalFor(m, i)
    return [{
      exerciseId: m.exerciseId,
      reps: total == null || rounds <= 0 ? null : Math.max(0, Math.round(total / rounds)),
      rounds: Math.round(rounds * 100) / 100,
      weight: m.weightKg ?? null,
      distanceKm: m.distanceM ? m.distanceM / 1000 : null,
      time: Math.round(durationSec),
    }]
  })
}

// ── reading movement names ─────────────────────────────────────────────────

/**
 * A movement name as a lookup key: case, spaces, hyphens and a plural "s"
 * don't matter ("Pull-ups" = "pull up" = "PULLUP").
 */
export const movementKey = (name: string): string =>
  name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '').replace(/s$/, '')

/**
 * How boxes write movements, and the catalogue exercise each one means.
 * Checked before the catalogue's own names, because a few of those mean
 * something else in a WOD: the catalogue's "Air Bike" is the bicycle crunch,
 * on a whiteboard it's the fan bike. A test checks every target exists.
 */
const ALIASES: Record<string, string> = {
  'Thruster': 'Barbell Thruster',
  'DB Thruster': 'Dumbbell Thruster',
  'Deadlift': 'Barbell Deadlift',
  'Squat': 'Air Squat',
  'Back Squat': 'Barbell Full Squat',
  'Front Squat': 'Barbell Front Squat',
  'Overhead Squat': 'Barbell Overhead Squat',
  'OHS': 'Barbell Overhead Squat',
  'Row': 'Rowing',
  'Rower': 'Rowing',
  'Row Erg': 'Rowing',
  'C2 Row': 'Rowing',
  'Ski': 'Ski Erg',
  'SkiErg': 'Ski Erg',
  'Bike': 'Assault Bike',
  'Air Bike': 'Assault Bike',
  'Echo Bike': 'Assault Bike',
  'Fan Bike': 'Assault Bike',
  'Bike Erg': 'Assault Bike',
  'Running': 'Run',
  'Kipping Pull-Up': 'Pull-Up',
  'Butterfly Pull-Up': 'Pull-Up',
  'C2B': 'Chest-to-Bar Pull-Up',
  'CTB': 'Chest-to-Bar Pull-Up',
  'Chest to Bar': 'Chest-to-Bar Pull-Up',
  'T2B': 'Toes-to-Bar',
  'TTB': 'Toes-to-Bar',
  'DU': 'Double Under',
  'Single Under': 'Jump Rope',
  'Skip': 'Jump Rope',
  'WB': 'Wall Ball',
  'Wall Ball Shot': 'Wall Ball',
  'KB Swing': 'Kettlebell Swing',
  'KBS': 'Kettlebell Swing',
  'American KB Swing': 'Kettlebell Swing',
  'Russian KB Swing': 'Kettlebell Swing',
  'HSPU': 'Handstand Push-Up',
  'MU': 'Muscle Up',
  'Ring Muscle-Up': 'Muscle Up',
  'BMU': 'Bar Muscle-Up',
  'BJ': 'Box Jump',
  'BBJO': 'Burpee Box Jump Over',
  'AbMat Sit-Up': 'Sit-Up',
  'Lunge': 'Walking Lunge',
  'C&J': 'Clean and Jerk',
  'CJ': 'Clean and Jerk',
  'Squat Clean': 'Clean',
  'PC': 'Power Clean',
  'HPC': 'Hang Power Clean',
  'PS': 'Power Snatch',
  'Squat Snatch': 'Snatch',
  'DB Snatch': 'Dumbbell One Arm Snatch',
  'Dumbbell Snatch': 'Dumbbell One Arm Snatch',
  'Push Press': 'Barbell Push Press',
  'Strict Press': 'Barbell Strict Press',
  'Shoulder Press': 'Barbell Strict Press',
  'Press': 'Barbell Strict Press',
  'Pistol': 'Single Leg Squat (Pistol) Male',
  'Dip': 'Ring Dips',
  'Ring Dip': 'Ring Dips',
  'HS Walk': 'Handstand Walk',
  'Farmers Carry': 'Farmers Walk',
  "Farmer's Carry": 'Farmers Walk',
  "Farmer's Walk": 'Farmers Walk',
  'Goblet Squat': 'Dumbbell Goblet Squat',
  'Box Step-Up': 'Dumbbell Step-Up',
  'Step-Up': 'Dumbbell Step-Up',
}

const ALIAS_BY_KEY = new Map(Object.entries(ALIASES).map(([from, to]) => [movementKey(from), to]))

/** The catalogue names the aliases point to (for the test) */
export const ALIAS_TARGETS = [...new Set(Object.values(ALIASES))]

/**
 * The exercise a written movement means, from `byKey` (the athlete's
 * exercises by movementKey of their name), or null: then it stays a text
 * line, part of the WOD but not of fatigue.
 */
export function matchMovement<E>(name: string, byKey: Map<string, E>): E | null {
  const lookup = (written: string) => {
    const key = movementKey(written)
    if (!key) return null
    const alias = ALIAS_BY_KEY.get(key)
    return (alias ? byKey.get(movementKey(alias)) : undefined) ?? byKey.get(key) ?? null
  }
  // As written; then without the unit words a board adds ("Cal Bike", "Row (m)");
  // then the first word alone, for shorthand plus a plain word ("C2B pull-ups")
  const plain = stripUnitWords(name)
  return lookup(name) ?? lookup(plain) ?? lookup(plain.split(/\s+/)[0] ?? '')
}

/** "Cal Bike" → "Bike", "Row (m)" → "Row", "Calorie Row" → "Row" */
const UNIT_WORDS = /\b(cals?|calories|calorie|metres|meters|m)\b|\(.*?\)/gi
export const stripUnitWords = (name: string) => name.replace(UNIT_WORDS, ' ').replace(/\s+/g, ' ').trim()

/** The written name counts calories ("Cal Bike", "Calorie Row") */
export const namesCalories = (name: string) => /\b(cals?|calories|calorie)\b/i.test(name)

/** "43/29", "60/40 kg", "9/6kg": men's / women's load; null if it isn't one */
export function loadPair(text: string): { men: number; women: number } | null {
  const m = text.trim().match(/^@?\s*(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)\s*(kg|kgs)?$/i)
  if (!m) return null
  const [men, women] = [Number(m[1].replace(',', '.')), Number(m[2].replace(',', '.'))]
  return men > 0 && women > 0 && men < 500 ? { men, women } : null
}

/** A score in words, for the coach: "4:05", "17 rounds + 2 reps", "capped at 2 rounds + 5 reps" */
export function scoreWords(format: WodFormat, s: WodScore): string {
  const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`
  const rounds = `${s.rounds ?? 0} ${format === 'emom' || format === 'intervals' || format === 'deathby' ? 'intervals' : 'rounds'}${s.reps ? ` + ${s.reps} reps` : ''}`
  if (format === 'fortime') return s.finished !== false ? clock(s.timeSec ?? 0) : `capped at ${rounds}`
  return rounds
}
