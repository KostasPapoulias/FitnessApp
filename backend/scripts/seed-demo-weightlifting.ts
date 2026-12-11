/**
 * Rebuilds the demo account as a weightlifter: 90 days of Olympic
 * weightlifting, one session every day, finishing today. Nothing else
 * (no runs, no bodybuilding, no WODs).
 *
 *   npx tsx scripts/seed-demo-weightlifting.ts
 *
 * The rows are the ones POST /api/weightlifting/log writes: each day goes
 * through the same rules as logSession() (logToWrites expands rows and
 * complexes into sets, the lift's preset start / receive fill in, the
 * session RPE lands on every set, the duration is estimated from the set
 * count). When a session beats a max he set, the seed says "yes" to the
 * "new max?" prompt, the way the app does after saving.
 *
 * What differs is only how it's written: logSession() saves one session per
 * call and replays the whole fatigue history after each, which is fine from
 * Render (next to the database) but thousands of round trips from a laptop
 * to Supabase. So the seed builds all 90 days in memory, inserts them with a
 * handful of bulk createMany calls, then scores everything once, the way the
 * production path does for an edited past session:
 *   recomputeStrengthEstimates → rescoreSession (each) → recomputeUserFatigue
 * If logSession() changes what it stores, change step 4 here to match.
 *
 * The story, in four-week blocks (three loading weeks, one deload):
 *   - his real strength rises ~10% over the 90 days,
 *   - day to day form wobbles around that trend (good days, flat days),
 *   - heavy Saturdays work up to a top single, which sometimes is a new max
 *     and sometimes ends in a miss,
 *   - the last week tapers into a test day yesterday, and today is easy.
 * A seeded random generator keeps it reproducible: same run, same history.
 *
 * Re-runnable: the demo user is deleted first and cascades take the rest.
 * Run it against whichever database DATABASE_URL points at.
 */
import 'dotenv/config'
import crypto from 'node:crypto'
import bcrypt from 'bcrypt'
import prisma from '../src/lib/prisma'
import { liftCatalogue, logToWrites, type LogEntry } from '../src/services/weightlifting-records.service'
import {
  estimatedDurationSeconds, maxCandidates, type LiftBase, type Max, type SetMark,
} from '../src/services/weightlifting.service'
import {
  recomputeStrengthEstimates, recomputeUserFatigue, rescoreSession,
} from '../src/services/fatigue-recompute.service'

const EMAIL = 'demo@somatrack.app'
const PASSWORD = 'Somatrack123'
const DAYS = 90

const PROFILE = {
  name: 'Alex Demo',
  weight: 81,
  height: 178,
  gender: 'male',
  fitnessLevel: 'intermediate',
  goal: 'strength',
  trainingDaysPerWeek: 7,
  experienceYears: 4,
  birthYear: 1998,
}

// ── lifts, by catalogue name ──────────────────────────────────────────────
const L = {
  snatch: 'Snatch',
  powerSnatch: 'Power Snatch',
  hangSnatch: 'Hang Snatch',
  muscleSnatch: 'Muscle Snatch',
  snatchPull: 'Snatch Pull',
  ohs: 'Barbell Overhead Squat',
  snatchBalance: 'Snatch Balance',
  clean: 'Clean',
  powerClean: 'Power Clean',
  hangClean: 'Hang Clean',
  cleanPull: 'Clean Pull',
  jerk: 'Jerk',
  cj: 'Clean & Jerk',
  pushPress: 'Barbell Push Press',
  strictPress: 'Barbell Strict Press',
  frontSquat: 'Barbell Front Squat',
  backSquat: 'Barbell Full Squat',
  rdl: 'Barbell Romanian Deadlift',
  goodMorning: 'Barbell Good Morning',
} as const
type LiftKey = keyof typeof L

/** Tested maxes, 95 days ago: an 81 kg lifter a few years in. */
const START: Record<LiftBase, number> = {
  SNATCH: 86,
  CLEAN: 110,
  JERK: 112,
  CLEAN_AND_JERK: 106,
  FRONT_SQUAT: 135,
  BACK_SQUAT: 158,
  DEADLIFT: 185,
}

/** How much his real strength grows over the 90 days. */
const GAIN: Record<LiftBase, number> = {
  SNATCH: 0.11,
  CLEAN: 0.10,
  JERK: 0.07,
  CLEAN_AND_JERK: 0.10,
  FRONT_SQUAT: 0.09,
  BACK_SQUAT: 0.09,
  DEADLIFT: 0.05,
}

/**
 * The plan for each week: the top % of the main lifts and the reps there.
 * Weeks 3 and 7 are deloads; 11 is the heaviest; 12 tapers into the test.
 */
const WEEKS: { top: number; reps: number; deload?: boolean }[] = [
  { top: 0.76, reps: 3 },
  { top: 0.80, reps: 2 },
  { top: 0.84, reps: 2 },
  { top: 0.70, reps: 2, deload: true },
  { top: 0.80, reps: 2 },
  { top: 0.84, reps: 2 },
  { top: 0.88, reps: 1 },
  { top: 0.70, reps: 2, deload: true },
  { top: 0.84, reps: 2 },
  { top: 0.88, reps: 1 },
  { top: 0.91, reps: 1 },
  { top: 0.93, reps: 1 },
  { top: 0.80, reps: 1 },
]

// ── a seeded random generator, so every run tells the same story ──────────
let seed = 20261210
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const gauss = () => Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand())
const pick = <T>(weighted: [T, number][]): T => {
  let r = rand() * weighted.reduce((n, [, w]) => n + w, 0)
  for (const [v, w] of weighted) if ((r -= w) <= 0) return v
  return weighted[0][0]
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// ── his strength on a given day ───────────────────────────────────────────

/** Day-to-day form: a slow wobble shared by every lift, ±4%. */
const FORM: number[] = (() => {
  const out: number[] = []
  let f = 0
  for (let d = 0; d < DAYS; d++) {
    f = clamp(0.7 * f + 0.014 * gauss(), -0.04, 0.04)
    const week = Math.floor(d / 7)
    // The third loading week of a block is the tired one; after the taper he's peaked
    const tired = week === 2 || week === 6 || week === 10 ? -0.012 : 0
    const peaked = d >= DAYS - 3 ? 0.02 : 0
    out.push(f + tired + peaked)
  }
  return out
})()

/** What he could actually lift today: the trend, then today's form. */
const dayMax = (base: LiftBase, d: number) =>
  START[base] * (1 + GAIN[base] * (d / (DAYS - 1))) * (1 + FORM[d])

/** Weightlifters load in 1 kg steps; squats and hinges in 2.5 kg. */
const roundKg = (kg: number, step = 1) => Math.round(kg / step) * step

/**
 * The chance one rep is made, from how heavy it is against today's max.
 * Reps in a set make each one a little harder.
 */
const makeChance = (ratio: number, reps: number, perRep = 0.03) => {
  const r = ratio * (1 + perRep * (reps - 1))
  if (r <= 0.86) return 0.995
  if (r >= 1.03) return 0.03
  return clamp(1 - ((r - 0.86) / 0.19) ** 2, 0.03, 0.995)
}

type Style = 'snatch' | 'clean' | 'jerk' | 'strength'
const MISSES: Record<Style, [string, number][]> = {
  snatch: [['forward', 35], ['behind', 20], ['early_arms', 15], ['hesitated', 10], ['footwork', 10], ['press_out', 10]],
  clean: [['forward', 40], ['early_arms', 20], ['hesitated', 20], ['footwork', 10], ['other', 10]],
  jerk: [['press_out', 30], ['forward', 30], ['footwork', 25], ['behind', 15]],
  strength: [['other', 1]],
}

// ── building a day's log ──────────────────────────────────────────────────

/** The maxes Alex has set, as the app reads them: the newest per base. */
const maxes: Record<LiftBase, number> = { ...START }

type Row = { weight: number; reps: number; sets: number; marks: SetMark[] }
type Entry = LogEntry & { rows: Row[] }

const LIFT_INFO: Record<LiftKey, { base: LiftBase | null; style: Style; step?: number }> = {
  snatch: { base: 'SNATCH', style: 'snatch' },
  powerSnatch: { base: 'SNATCH', style: 'snatch' },
  hangSnatch: { base: 'SNATCH', style: 'snatch' },
  muscleSnatch: { base: 'SNATCH', style: 'snatch' },
  snatchPull: { base: 'SNATCH', style: 'strength', step: 2.5 },
  ohs: { base: 'SNATCH', style: 'strength' },
  snatchBalance: { base: 'SNATCH', style: 'snatch' },
  clean: { base: 'CLEAN', style: 'clean' },
  powerClean: { base: 'CLEAN', style: 'clean' },
  hangClean: { base: 'CLEAN', style: 'clean' },
  cleanPull: { base: 'CLEAN', style: 'strength', step: 2.5 },
  jerk: { base: 'JERK', style: 'jerk' },
  cj: { base: 'CLEAN_AND_JERK', style: 'clean' },
  // Presses and hinges read % off their own max, which Alex never set
  pushPress: { base: null, style: 'strength' },
  strictPress: { base: null, style: 'strength' },
  frontSquat: { base: 'FRONT_SQUAT', style: 'strength', step: 2.5 },
  backSquat: { base: 'BACK_SQUAT', style: 'strength', step: 2.5 },
  rdl: { base: null, style: 'strength', step: 2.5 },
  goodMorning: { base: null, style: 'strength', step: 2.5 },
}

/**
 * How strong a variation is next to its base, so a power snatch isn't made
 * at snatch weights. Presses and hinges: kg as a share of the back squat.
 */
const RELATIVE: Partial<Record<LiftKey, number>> = {
  powerSnatch: 0.84,
  hangSnatch: 0.93,
  muscleSnatch: 0.68,
  snatchPull: 1.25,
  ohs: 1.12,
  snatchBalance: 1.03,
  powerClean: 0.85,
  hangClean: 0.94,
  cleanPull: 1.22,
  pushPress: 0.52,
  strictPress: 0.38,
  rdl: 0.82,
  goodMorning: 0.5,
}

/** The kg a lift can really do today. */
const capacity = (key: LiftKey, d: number) => {
  const { base } = LIFT_INFO[key]
  const ref = base ?? 'BACK_SQUAT'
  return dayMax(ref, d) * (RELATIVE[key] ?? 1)
}

/** The kg its % is read against: the max he set for its base, scaled for variations. */
const planned = (key: LiftKey) => {
  const { base } = LIFT_INFO[key]
  return maxes[base ?? 'BACK_SQUAT'] * (RELATIVE[key] ?? 1)
}

/** One set as it went: reps made, and why it was missed when one was. */
const doSet = (key: LiftKey, weight: number, reps: number, d: number): SetMark => {
  const { style } = LIFT_INFO[key]
  const ratio = weight / capacity(key, d)
  const perRep = style === 'strength' ? 0.025 : 0.03
  let made = 0
  while (made < reps && rand() < makeChance(ratio, reps, perRep)) made++
  // Squats and pulls past halfway are ground out more often than not
  if (style === 'strength' && made < reps && made >= reps / 2 && rand() < 0.6) made = reps
  if (made === reps) {
    // Now and then a light classic snatch or clean gets caught high
    const high = (style === 'snatch' || style === 'clean') && (key === 'snatch' || key === 'clean') && ratio < 0.8 && rand() < 0.06
    return high ? { made, receive: 'power' } : { made }
  }
  return { made, miss: pick(MISSES[style]) }
}

/** A row of identical sets at one weight. */
const row = (key: LiftKey, kg: number, reps: number, sets: number, d: number): Row => {
  const weight = roundKg(kg, LIFT_INFO[key].step ?? 1)
  return { weight, reps, sets, marks: Array.from({ length: sets }, () => doSet(key, weight, reps, d)) }
}

/** Warm-up rows from about half up to the work, then the work sets. */
const workUp = (key: LiftKey, pct: number, reps: number, sets: number, d: number): Row[] => {
  const top = planned(key) * pct
  const steps = pct >= 0.85 ? [0.55, 0.65, 0.75, 0.82] : pct >= 0.75 ? [0.55, 0.65, 0.72] : [0.55, 0.62]
  const ramp = steps
    .filter((s) => s < pct - 0.03)
    .map((s) => row(key, planned(key) * s, Math.min(3, reps + 1), 1, d))
  const work = row(key, top, reps, sets, d)
  // A missed work set: drop 3–5% and finish the sets there
  const missed = work.marks.findIndex((m) => m.made < reps)
  if (missed >= 0 && missed < sets - 1) {
    const kept: Row = { ...work, sets: missed + 1, marks: work.marks.slice(0, missed + 1) }
    return [...ramp, kept, row(key, top * (0.95 + rand() * 0.02), reps, sets - missed - 1, d)]
  }
  return [...ramp, work]
}

/**
 * Heavy singles, the way a lifter works up on a heavy day: big jumps while
 * it's light, small ones near the max, stopping after two misses in a row,
 * a little past his max, or when a single already felt like the day's limit.
 */
const toHeavySingle = (key: LiftKey, from: number, d: number, attempts = 8): Row[] => {
  const rows = workUp(key, from, 1, 1, d)
  const step = LIFT_INFO[key].step ?? 1
  const max = planned(key)
  const ceiling = max * 1.05
  let kg = rows[rows.length - 1].weight
  let misses = 0
  for (let i = 0; i < attempts && misses < 2; i++) {
    const last = rows[rows.length - 1]
    const made = last.marks.every((m) => m.made >= last.reps)
    if (made) {
      // Called it: that one was about all he had today
      if (last.weight / capacity(key, d) > 0.96 && rand() < 0.5) break
      const jump = kg < max * 0.92 ? 0.04 : kg < max ? 0.02 : 0.01
      kg = roundKg(kg + Math.max(step, max * jump), step)
    }
    if (kg > ceiling) break
    const r = row(key, kg, 1, 1, d)
    rows.push(r)
    misses = r.marks[0].made === 0 ? misses + 1 : 0
  }
  return rows
}

/** How the lift felt, from how heavy it went and whether anything was missed. */
const feelOf = (rows: Row[], key: LiftKey, d: number): LogEntry['feel'] => {
  const top = Math.max(...rows.map((r) => r.weight))
  const ratio = top / capacity(key, d)
  const missed = rows.some((r) => r.marks.some((m) => m.made < r.reps))
  if (ratio > 0.97 && !missed) return 'max'
  if (missed) return ratio > 0.93 ? 'max' : 'hard'
  if (ratio < 0.75) return 'easy'
  if (ratio < 0.85) return 'good'
  return 'solid'
}

const ids = new Map<string, string>()
const entry = (key: LiftKey, rows: Row[], d: number, note?: string): Entry => {
  const { base } = LIFT_INFO[key]
  return {
    exerciseId: ids.get(L[key])!,
    feel: feelOf(rows, key, d),
    maxKg: base ? maxes[base] : null,
    note: note ?? null,
    rows,
  }
}

/** Clean + front squat + jerk as one set, % of the clean & jerk. */
const complexEntry = (pct: number, sets: number, d: number): Entry => {
  const weight = roundKg(maxes.CLEAN_AND_JERK * pct)
  const parts: LiftKey[] = ['clean', 'frontSquat', 'jerk']
  const marks: SetMark[] = Array.from({ length: sets }, () => {
    for (const [p, key] of parts.entries()) {
      // The jerk comes after a clean and a squat: a little harder than fresh
      const tired = p === 2 ? 1.04 : 1
      if (rand() >= makeChance((weight * tired) / capacity(key, d), 1)) {
        return { made: 0, missPart: p, miss: pick(MISSES[LIFT_INFO[key].style]) }
      }
    }
    return { made: 1 }
  })
  const ramp: Row = { weight: roundKg(maxes.CLEAN_AND_JERK * (pct - 0.1)), reps: 1, sets: 1, marks: [{ made: 1 }] }
  const missed = marks.some((m) => m.made < 1)
  return {
    complex: { parts: parts.map((k) => ({ exerciseId: ids.get(L[k])!, reps: 1 })) },
    feel: missed ? 'hard' : pct > 0.82 ? 'solid' : 'good',
    maxKg: maxes.CLEAN_AND_JERK,
    note: null,
    rows: [ramp, { weight, reps: 1, sets, marks }],
  }
}

const SESSION_NOTES = [
  'Felt quick under the bar today.',
  'Slept badly, kept it honest.',
  'Hips a bit tight, long warm-up.',
  'Good session, consistent positions.',
  'Coach had me focus on the second pull.',
  'Legs heavy from yesterday.',
  'Bar was moving well.',
  'Hot gym, short rests.',
]
const LIFT_NOTES: Partial<Record<LiftKey, string[]>> = {
  snatch: ['Stayed over the bar longer.', 'Pulled early with the arms on the miss.', 'Turnover felt fast.'],
  clean: ['Elbows were fast.', 'Got pulled forward off the floor.'],
  jerk: ['Dip was straight, drive good.', 'Front foot short on the miss.'],
  cj: ['Recovery out of the clean took too long.', 'Jerk felt solid today.'],
}
const maybeNote = (key: LiftKey) => (rand() < 0.12 && LIFT_NOTES[key] ? pick(LIFT_NOTES[key]!.map((n) => [n, 1])) : undefined)

/**
 * A day of training. The week has a fixed shape:
 *   Mon snatch + back squat + snatch pulls
 *   Tue clean & jerk + front squat + RDL
 *   Wed light: power snatch, power clean, push press
 *   Thu hang snatch, a clean + front squat + jerk complex, clean pulls
 *   Fri snatch, jerk from the rack, back squat
 *   Sat heavy: snatch, clean & jerk and front squat to a top single
 *   Sun recovery: muscle snatch, overhead squat, good morning, strict press
 */
const buildDay = (d: number): { entries: Entry[]; rpe: number; note: string | null } => {
  const week = WEEKS[Math.min(Math.floor(d / 7), WEEKS.length - 1)]
  const t = week.top
  const dow = d % 7
  const last = DAYS - 1
  const sq = week.deload ? 0.65 : t - 0.06
  const e = (key: LiftKey, rows: Row[]) => entry(key, rows, d, maybeNote(key))

  // The final days: openers, the test day, then an easy one today
  if (d === last) {
    return {
      rpe: 4,
      note: 'Easy day after the test. Just moving.',
      entries: [
        e('muscleSnatch', workUp('muscleSnatch', 0.6, 3, 3, d)),
        e('ohs', workUp('ohs', 0.6, 3, 3, d)),
      ],
    }
  }
  if (d === last - 1) {
    return {
      rpe: 9.5,
      note: 'Test day. Worked up to heavy singles like a meet.',
      entries: [
        e('snatch', toHeavySingle('snatch', 0.9, d)),
        e('cj', toHeavySingle('cj', 0.9, d)),
        e('backSquat', toHeavySingle('backSquat', 0.9, d)),
      ],
    }
  }
  if (d >= last - 5) {
    return {
      rpe: 6,
      note: d === last - 2 ? 'Openers only. Saving it for tomorrow.' : null,
      entries: [
        e('snatch', workUp('snatch', d === last - 2 ? 0.85 : 0.78, 1, 3, d)),
        e('cj', workUp('cj', d === last - 2 ? 0.85 : 0.78, 1, 2, d)),
        ...(d < last - 3 ? [e('frontSquat', workUp('frontSquat', 0.75, 2, 3, d))] : []),
      ],
    }
  }

  const note = rand() < 0.18 ? pick(SESSION_NOTES.map((n) => [n, 1])) : null
  const rpe = Math.round(clamp((week.deload ? 5.5 : 6 + (t - 0.76) * 14) + gauss() * 0.6, 4, 9.5) * 2) / 2

  switch (dow) {
    case 0:
      return {
        rpe, note,
        entries: [
          e('snatch', workUp('snatch', t, week.reps, week.deload ? 3 : 4, d)),
          e('backSquat', workUp('backSquat', sq, week.reps >= 2 ? 5 : 3, 4, d)),
          e('snatchPull', workUp('snatchPull', week.deload ? 0.8 : 0.9, 3, 3, d)),
        ],
      }
    case 1:
      return {
        rpe, note,
        entries: [
          e('cj', workUp('cj', t, 1, week.deload ? 3 : 5, d)),
          e('frontSquat', workUp('frontSquat', sq, 3, 4, d)),
          e('rdl', workUp('rdl', 0.85, 6, 3, d)),
        ],
      }
    case 2:
      return {
        rpe: Math.max(4, rpe - 1.5), note,
        entries: [
          e('powerSnatch', workUp('powerSnatch', 0.75, 2, 4, d)),
          e('powerClean', workUp('powerClean', 0.75, 2, 4, d)),
          e('pushPress', workUp('pushPress', 0.85, 4, 3, d)),
        ],
      }
    case 3:
      return {
        rpe, note,
        entries: [
          e('hangSnatch', workUp('hangSnatch', t - 0.04, 2, 4, d)),
          complexEntry(week.deload ? 0.68 : t - 0.06, week.deload ? 3 : 4, d),
          e('cleanPull', workUp('cleanPull', week.deload ? 0.8 : 0.92, 3, 3, d)),
        ],
      }
    case 4:
      return {
        rpe, note,
        entries: [
          e('snatch', workUp('snatch', t - 0.04, week.reps, 3, d)),
          e('jerk', workUp('jerk', t, week.reps, 3, d)),
          e('backSquat', workUp('backSquat', sq + 0.05, week.reps >= 2 ? 3 : 2, 3, d)),
        ],
      }
    case 5:
      // Deload Saturdays stay light; the rest work up to a heavy single
      return week.deload
        ? {
            rpe, note,
            entries: [
              e('snatch', workUp('snatch', 0.72, 1, 3, d)),
              e('cj', workUp('cj', 0.72, 1, 3, d)),
              e('frontSquat', workUp('frontSquat', 0.7, 2, 3, d)),
            ],
          }
        : {
            rpe: Math.min(9.5, rpe + 1), note,
            entries: [
              e('snatch', toHeavySingle('snatch', t + 0.02, d)),
              e('cj', toHeavySingle('cj', t + 0.02, d)),
              e('frontSquat', toHeavySingle('frontSquat', t, d)),
            ],
          }
    default:
      return {
        rpe: 4.5, note: null,
        entries: [
          e('muscleSnatch', workUp('muscleSnatch', 0.65, 3, 3, d)),
          e('ohs', workUp('ohs', 0.65, 3, 3, d)),
          e('goodMorning', workUp('goodMorning', 0.8, 6, 3, d)),
          e('strictPress', workUp('strictPress', 0.8, 5, 3, d)),
        ],
      }
  }
}

// ── dates ─────────────────────────────────────────────────────────────────
const at = (daysAgo: number, hour = 18, minute = 0): Date => {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  d.setHours(hour, minute, 0, 0)
  return d
}
const isoDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

// ── main ──────────────────────────────────────────────────────────────────
async function main() {
  console.log(`\nSeeding ${EMAIL} — ${DAYS} days of weightlifting\n`)

  // 1. every lift must be in the catalogue as a weightlifting lift
  const catalogue = await liftCatalogue()
  for (const [id, lift] of catalogue) ids.set(lift.name, id)
  const missing = Object.values(L).filter((n) => !ids.has(n))
  if (missing.length) {
    throw new Error(
      'These lifts are not in the catalogue as weightlifting lifts. Run `npx prisma migrate deploy` ' +
      `and \`npx prisma db seed\` first:\n  ${missing.join('\n  ')}`,
    )
  }
  console.log(`  ✔ resolved ${Object.keys(L).length} lifts`)

  // 2. a clean slate; cascades remove sessions, maxes, fatigue, everything
  await prisma.user.deleteMany({ where: { email: EMAIL } })
  const { id: userId } = await prisma.user.create({
    data: {
      email: EMAIL,
      password: await bcrypt.hash(PASSWORD, 10),
      profile: {
        create: {
          name: PROFILE.name,
          weight: PROFILE.weight,
          height: PROFILE.height,
          gender: PROFILE.gender,
          fitnessLevel: PROFILE.fitnessLevel,
          goal: PROFILE.goal,
          trainingDaysPerWeek: PROFILE.trainingDaysPerWeek,
          experienceYears: PROFILE.experienceYears,
          birthDate: new Date(Date.UTC(PROFILE.birthYear, 3, 4)),
          // Set, so the app never sends the demo through onboarding
          onboardingCompletedAt: at(DAYS + 5),
          optionalStageDoneAt: at(DAYS + 5),
        },
      },
      settings: { create: { language: 'en', preferredUnit: 'metric', theme: 'dark' } },
      notificationPref: { create: { pushEnabled: false, timezone: 'Europe/Athens' } },
      weightliftingProfile: { create: { experience: 'intermediate' } },
    },
    select: { id: true },
  })

  const equipment = await prisma.equipment.findMany({ where: { name: { in: ['Barbell'] } }, select: { id: true } })
  await prisma.userEquipment.createMany({ data: equipment.map((e) => ({ userId, equipmentId: e.id })), skipDuplicates: true })
  console.log('  ✔ user, profile, settings, weightlifting profile')

  // 3. the maxes he tested before the block, and his cues
  const tested = at(DAYS + 5, 12)
  const maxRows = (Object.keys(START) as LiftBase[]).map((base) => ({
    userId, base, weight: START[base], date: tested, source: 'tested',
  }))
  await prisma.liftCue.createMany({
    data: [
      [L.snatch, 'Push the floor, stay over it'],
      [L.clean, 'Elbows fast'],
      [L.jerk, 'Dip straight, drive through the heels'],
    ].map(([name, cue]) => ({ userId, exerciseId: ids.get(name)!, cue })),
  })

  // 4. ninety days, oldest first, built in memory as logSession() stores them
  const startOf = (exerciseId: string) => {
    const lift = catalogue.get(exerciseId)!
    return lift.style ? lift.start : null
  }
  const receiveOf = (exerciseId: string, receive: string | null) => {
    const lift = catalogue.get(exerciseId)!
    return lift.style ? (receive ?? lift.receive) : null
  }

  const sessions: { id: string; userId: string; dateTime: Date; duration: number; notes: string | null }[] = []
  const exercises: {
    id: string; sessionId: string; exerciseId: string; orderIndex: number; notes: string | null
    liftFeel: string | null; liftMax: number | null; liftComplex?: { id: string; parts: { exerciseId: string; reps: number }[] }
  }[] = []
  const setRows: { id: string; workoutExerciseId: string; setNumber: number; setType: 'STRENGTH'; rpe: number }[] = []
  const strengthRows: { setId: string; reps: number; weight: number }[] = []
  const liftRows: { setId: string; madeReps: number; start: string | null; receive: string | null; missReason: string | null }[] = []
  const bodyweights: { userId: string; type: 'WEIGHT'; value: number; measuredAt: Date; source: string }[] = []
  const newMaxes: string[] = []
  let missed = 0

  for (let d = 0; d < DAYS; d++) {
    const daysAgo = DAYS - 1 - d
    const { entries, rpe, note } = buildDay(d)
    // Today's session must already be over when the seed runs
    const dateTime = daysAgo === 0 ? new Date(Date.now() - 2 * 3600 * 1000) : at(daysAgo, d % 7 === 6 ? 10 : 18, 30)
    // Bodyweight on Monday mornings: drifting down half a kilo, with noise
    const bodyweight = d % 7 === 0 ? Math.round((81.4 - d * 0.006 + gauss() * 0.3) * 10) / 10 : null

    const sessionId = crypto.randomUUID()
    const writes = logToWrites(entries, () => crypto.randomUUID())
    const totalSets = entries.reduce((n, l) => n + l.rows.reduce((m, r) => m + r.sets, 0), 0)
    sessions.push({ id: sessionId, userId, dateTime, duration: estimatedDurationSeconds(totalSets), notes: note })
    if (bodyweight) bodyweights.push({ userId, type: 'WEIGHT', value: bodyweight, measuredAt: dateTime, source: 'weightlifting' })

    const stored: { exerciseId: string; weight: number; madeReps: number; start: string | null; receive: string | null }[] = []
    for (const [i, w] of writes.entries()) {
      const workoutExerciseId = crypto.randomUUID()
      exercises.push({
        id: workoutExerciseId, sessionId, exerciseId: w.exerciseId, orderIndex: i + 1, notes: w.note,
        liftFeel: w.feel, liftMax: w.maxKg, liftComplex: w.complex ?? undefined,
      })
      for (const [n, set] of w.sets.entries()) {
        const setId = crypto.randomUUID()
        const start = startOf(w.exerciseId)
        const receive = receiveOf(w.exerciseId, set.receive)
        setRows.push({ id: setId, workoutExerciseId, setNumber: n + 1, setType: 'STRENGTH', rpe })
        strengthRows.push({ setId, reps: set.reps, weight: set.weight })
        liftRows.push({ setId, madeReps: set.madeReps, start, receive, missReason: set.missReason })
        stored.push({ exerciseId: w.exerciseId, weight: set.weight, madeReps: set.madeReps, start, receive })
        if (set.madeReps < set.reps) missed++
      }
    }

    // "New max?" → yes, dated to the session
    const current = Object.fromEntries(
      (Object.keys(maxes) as LiftBase[]).map((b) => [b, { weight: maxes[b], source: 'tested' } satisfies Max]),
    )
    for (const c of maxCandidates(stored, current, catalogue)) {
      maxRows.push({ userId, base: c.base, weight: c.weight, date: dateTime, source: 'logged' })
      maxes[c.base] = c.weight
      newMaxes.push(`${isoDay(dateTime)}  ${c.base.padEnd(15)} ${c.previous} → ${c.weight} kg`)
    }
  }

  // Parents before children; chunked to stay well under Postgres' parameter limit
  const insert = async <T>(rows: T[], create: (data: T[]) => Promise<unknown>) => {
    for (let i = 0; i < rows.length; i += 1000) await create(rows.slice(i, i + 1000))
  }
  await insert(sessions, (data) => prisma.workoutSession.createMany({ data }))
  await insert(exercises, (data) => prisma.workoutExercise.createMany({ data }))
  await insert(setRows, (data) => prisma.workoutSet.createMany({ data }))
  await insert(strengthRows, (data) => prisma.setStrength.createMany({ data }))
  await insert(liftRows, (data) => prisma.setLift.createMany({ data }))
  await prisma.biometric.createMany({ data: bodyweights })
  await prisma.liftMax.createMany({ data: maxRows })
  console.log(`  ✔ ${sessions.length} sessions, ${setRows.length} sets, ${missed} missed, ${maxRows.length} maxes, 3 cues`)

  // 5. score it: strength estimates first, so every session is scored against them
  const started = Date.now()
  await recomputeStrengthEstimates(userId, [...new Set(exercises.map((e) => e.exerciseId))])
  for (let i = 0; i < sessions.length; i += 6) {
    await Promise.all(sessions.slice(i, i + 6).map((s) => rescoreSession(userId, s.id)))
    if ((i + 6) % 30 === 0) console.log(`    … scored ${i + 6}/${sessions.length} (${Math.round((Date.now() - started) / 1000)} s)`)
  }
  await recomputeUserFatigue(userId)
  console.log(`  ✔ strength estimates, session scores and fatigue (${Math.round((Date.now() - started) / 1000)} s)`)

  // 6. what the demo opens on
  console.log('\n── maxes he confirmed along the way ──')
  for (const line of newMaxes) console.log(`  ${line}`)
  console.log('\n── maxes now ──')
  for (const base of Object.keys(START) as LiftBase[]) {
    console.log(`  ${base.padEnd(15)} ${START[base]} → ${maxes[base]} kg`)
  }
  console.log(`\n  ${EMAIL} / ${PASSWORD}\n`)
}

main()
  .catch((err) => {
    console.error('\nSeed failed:', err instanceof Error ? err.message : err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
