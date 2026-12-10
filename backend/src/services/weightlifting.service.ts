/**
 * Weightlifting rules, pure (no database): which options a lift takes, what
 * counts as a record, how maxes are estimated, and when a set is a PR.
 * The database side is weightlifting-records.service.ts.
 *
 * Coaching sources for the numbers are in backend/WEIGHTLIFTING.md.
 */

export const EXPERIENCES = ['beginner', 'intermediate', 'advanced'] as const
export type Experience = typeof EXPERIENCES[number]

export const LIFT_BASES = [
  'SNATCH', 'CLEAN', 'JERK', 'CLEAN_AND_JERK', 'FRONT_SQUAT', 'BACK_SQUAT', 'DEADLIFT',
] as const
export type LiftBase = typeof LIFT_BASES[number]

export type LiftStyle = 'snatch' | 'clean' | 'jerk'

export const STARTS = [
  'floor', 'hang_above_knee', 'hang_knee', 'hang_below_knee', 'blocks', 'hip', 'tall', 'front', 'behind_neck',
] as const
export const RECEIVES = ['squat', 'power', 'muscle', 'split', 'push'] as const
export type Start = typeof STARTS[number]
export type Receive = typeof RECEIVES[number]

/** Why a rep was missed: the common faults coaches name */
export const MISS_REASONS = [
  'forward', 'behind', 'press_out', 'hesitated', 'early_arms', 'footwork', 'other',
] as const

/** The options each style takes. The first of each is the classic (competition) form. */
export const STYLE_OPTIONS: Record<LiftStyle, { starts: Start[]; receives: Receive[] }> = {
  snatch: {
    starts: ['floor', 'hang_above_knee', 'hang_knee', 'hang_below_knee', 'blocks', 'hip', 'tall'],
    receives: ['squat', 'power', 'split', 'muscle'],
  },
  clean: {
    starts: ['floor', 'hang_above_knee', 'hang_knee', 'hang_below_knee', 'blocks', 'hip', 'tall'],
    receives: ['squat', 'power', 'split', 'muscle'],
  },
  jerk: {
    starts: ['front', 'behind_neck'],
    receives: ['split', 'power', 'push', 'squat'],
  },
}

/** Checks a set's start / receive against the lift. Returns an error message or null. */
export const checkLiftOptions = (
  style: string | null,
  start: string | null | undefined,
  receive: string | null | undefined,
): string | null => {
  if (!style) {
    return start || receive ? 'This lift has no start or receive options.' : null
  }
  const options = STYLE_OPTIONS[style as LiftStyle]
  if (!options) return null
  if (start && !options.starts.includes(start as Start)) return 'That start position does not apply to this lift.'
  if (receive && !options.receives.includes(receive as Receive)) return 'That receive does not apply to this lift.'
  return null
}

/** The key a variant's records are kept under: '' when the lift has no options. */
export const variantKey = (start?: string | null, receive?: string | null): string =>
  start || receive ? `${start ?? ''}|${receive ?? ''}` : ''

/**
 * Whether a variant counts toward its lift's competition max. From the floor
 * (or the rack, for the jerk), received the way a meet allows: a squat or
 * split snatch / clean, any jerk.
 */
export const isClassicVariant = (style: string | null, start?: string | null, receive?: string | null): boolean => {
  if (!style) return true
  if (style === 'jerk') return (start ?? 'front') === 'front'
  return (start ?? 'floor') === 'floor' && ['squat', 'split'].includes(receive ?? 'squat')
}

// ── bests ────────────────────────────────────────────────────────────────

/** One logged weightlifting set, as the best-finder needs it. */
export interface LiftSetRow {
  setId: string
  exerciseId: string
  start: string | null
  receive: string | null
  reps: number
  madeReps: number
  weight: number
  date: Date
}

/** A best: the heaviest made weight for a lift, variant and rep count. */
export interface Best {
  exerciseId: string
  variant: string
  reps: number
  weight: number
  date: Date | null
  /** Where it came from: a logged set, or entered by hand in setup */
  source: 'logged' | 'record'
  setId?: string
}

const bestKey = (exerciseId: string, variant: string, reps: number) => `${exerciseId}#${variant}#${reps}`

/**
 * What a set proves. Any made rep proves a single at that weight; a set where
 * every rep was made also proves an N-rep best (a triple at 100 with all three
 * made is a 3RM at 100, and a 1RM-at-least at 100).
 */
export const setClaims = (row: LiftSetRow): { reps: number; weight: number }[] => {
  if (row.madeReps < 1 || row.weight <= 0) return []
  const claims = [{ reps: 1, weight: row.weight }]
  if (row.reps > 1 && row.madeReps >= row.reps) claims.push({ reps: row.reps, weight: row.weight })
  return claims
}

/** Every best, from logged sets and hand-entered records. Ties go to the earlier one. */
export const computeBests = (
  rows: LiftSetRow[],
  records: { exerciseId: string; variant: string; reps: number; weight: number; achievedAt: Date | null }[],
): Best[] => {
  const bests = new Map<string, Best>()
  const offer = (b: Best) => {
    const key = bestKey(b.exerciseId, b.variant, b.reps)
    const current = bests.get(key)
    if (!current || b.weight > current.weight) bests.set(key, b)
  }
  for (const r of records) {
    offer({ ...r, date: r.achievedAt, source: 'record' })
  }
  // Oldest first, so a later equal weight never replaces the first time it was hit
  for (const row of [...rows].sort((a, b) => a.date.getTime() - b.date.getTime())) {
    for (const claim of setClaims(row)) {
      offer({
        exerciseId: row.exerciseId,
        variant: variantKey(row.start, row.receive),
        reps: claim.reps,
        weight: claim.weight,
        date: row.date,
        source: 'logged',
        setId: row.setId,
      })
    }
  }
  return [...bests.values()]
}

export interface PrResult {
  reps: number
  weight: number
  variant: string
  /** The best it beat; null when there was none (a first record) */
  previous: number | null
}

/**
 * Which bests a newly logged set beats. `others` are the athlete's bests
 * WITHOUT this set (so re-logging the same set doesn't compare it to itself).
 */
export const detectPrs = (set: LiftSetRow, others: Best[]): PrResult[] => {
  const variant = variantKey(set.start, set.receive)
  return setClaims(set).flatMap((claim) => {
    const previous = others.find(
      (b) => b.exerciseId === set.exerciseId && b.variant === variant && b.reps === claim.reps,
    )
    if (previous && claim.weight <= previous.weight) return []
    return [{ reps: claim.reps, weight: claim.weight, variant, previous: previous?.weight ?? null }]
  })
}

// ── maxes ────────────────────────────────────────────────────────────────

export interface Max {
  weight: number
  /**
   * tested: a max the athlete entered (Maxes screen). record / logged: known
   * from setup records and logged sets. estimate: derived from another max
   * (see `from`).
   */
  source: 'tested' | 'record' | 'logged' | 'estimate'
  from?: LiftBase
  date?: Date | null
  /** A dated max the athlete set (LiftMax), so it can be removed */
  id?: string
}

/**
 * How much of a front squat turns into a clean. The single biggest effect of
 * experience: an advanced lifter cleans ~92% of the front squat (120 → 110), a
 * beginner far less, because technique, not leg strength, limits the lift.
 * Coaching rules of thumb (Takano, Everett), not laws; limb length moves them.
 */
export const CLEAN_FROM_FRONT_SQUAT: Record<Experience, number> = {
  beginner: 0.68,
  intermediate: 0.82,
  advanced: 0.92,
}
/** Snatch ≈ 78–83% of the clean & jerk at every level. */
export const SNATCH_FROM_CJ = 0.8
/** The jerk usually limits the C&J slightly. */
export const CJ_FROM_CLEAN = 0.97
/** Front squat ≈ 85% of the back squat. */
export const FRONT_FROM_BACK = 0.85

/** Estimates are rounded DOWN to the kilo: a guess should never flatter. */
const est = (weight: number, from: LiftBase): Max => ({ weight: Math.floor(weight), source: 'estimate', from })

/**
 * Fills the maxes the athlete doesn't have from the ones they do. Known maxes
 * are never changed; estimates are marked, and the app labels them as such.
 */
export const fillMaxes = (
  known: Partial<Record<LiftBase, Max>>,
  experience: Experience,
): Partial<Record<LiftBase, Max>> => {
  const m: Partial<Record<LiftBase, Max>> = { ...known }

  if (!m.FRONT_SQUAT && m.BACK_SQUAT) m.FRONT_SQUAT = est(m.BACK_SQUAT.weight * FRONT_FROM_BACK, 'BACK_SQUAT')

  // Only a squat known: the clean comes from it, scaled by experience
  if (!m.CLEAN && !m.CLEAN_AND_JERK && !m.JERK && !m.SNATCH && m.FRONT_SQUAT) {
    m.CLEAN = est(m.FRONT_SQUAT.weight * CLEAN_FROM_FRONT_SQUAT[experience], 'FRONT_SQUAT')
  }

  // The C&J anchors the rest: take it from the most direct source available
  if (!m.CLEAN_AND_JERK) {
    if (m.CLEAN && m.JERK) m.CLEAN_AND_JERK = est(Math.min(m.CLEAN.weight, m.JERK.weight), 'CLEAN')
    else if (m.CLEAN) m.CLEAN_AND_JERK = est(m.CLEAN.weight * CJ_FROM_CLEAN, 'CLEAN')
    else if (m.JERK) m.CLEAN_AND_JERK = est(m.JERK.weight * CJ_FROM_CLEAN, 'JERK')
    else if (m.SNATCH) m.CLEAN_AND_JERK = est(m.SNATCH.weight / SNATCH_FROM_CJ, 'SNATCH')
  }
  if (!m.CLEAN && m.CLEAN_AND_JERK) m.CLEAN = est(m.CLEAN_AND_JERK.weight / CJ_FROM_CLEAN, 'CLEAN_AND_JERK')
  if (!m.JERK && m.CLEAN_AND_JERK) m.JERK = est(m.CLEAN_AND_JERK.weight, 'CLEAN_AND_JERK')
  if (!m.SNATCH && m.CLEAN_AND_JERK) m.SNATCH = est(m.CLEAN_AND_JERK.weight * SNATCH_FROM_CJ, 'CLEAN_AND_JERK')

  return m
}

/** A lift as the max-finder needs it. `definesMax`: its best classic single IS the base's max. */
export interface LiftInfo {
  base: LiftBase
  style: string | null
  definesMax: boolean
}

/** The bases whose max may come from a rep-based estimate (trained in sets of 3–5) */
export const STRENGTH_BASES = ['FRONT_SQUAT', 'BACK_SQUAT', 'DEADLIFT'] as const
export type StrengthBase = typeof STRENGTH_BASES[number]

/**
 * The known maxes, from bests. A base's max is the best classic single of the
 * lift that defines it (the Snatch for SNATCH, never a hang or power snatch);
 * a C&J also proves the clean and the jerk at that weight.
 */
export const knownMaxes = (
  bests: Best[],
  liftsById: Map<string, LiftInfo>,
  strengthEstimates: Partial<Record<StrengthBase, number>> = {},
): Partial<Record<LiftBase, Max>> => {
  const out: Partial<Record<LiftBase, Max>> = {}
  const offer = (base: LiftBase, max: Max) => {
    const current = out[base]
    if (!current || max.weight > current.weight) out[base] = max
  }

  for (const best of bests) {
    if (best.reps !== 1) continue
    const lift = liftsById.get(best.exerciseId)
    if (!lift) continue
    // Only the defining lift sets the max: a clean pull at 140 is not a 140 clean
    if (!lift.definesMax) continue
    const [start, receive] = best.variant ? best.variant.split('|') : [null, null]
    if (!isClassicVariant(lift.style, start || null, receive || null)) continue

    const max: Max = { weight: best.weight, source: best.source, date: best.date }
    offer(lift.base, max)
    if (lift.base === 'CLEAN_AND_JERK') {
      offer('CLEAN', max)
      offer('JERK', max)
    }
  }

  // Squats and deadlifts are trained in sets of 3–5 more than singles, so
  // their rep-based estimate is a fair max where no single is known
  for (const base of STRENGTH_BASES) {
    const e1rm = strengthEstimates[base]
    if (e1rm && !out[base]) out[base] = { weight: Math.floor(e1rm), source: 'logged' }
  }
  return out
}

// ── rest ─────────────────────────────────────────────────────────────────

/**
 * Rest by intensity. Two studies on elite lifters found 3 minutes kept
 * technique and power between maximal clean & jerks better than 2 minutes;
 * lighter technique work needs less.
 */
export const restForPercent = (percent: number | null): number => {
  if (percent == null) return 120
  if (percent >= 85) return 180
  if (percent >= 75) return 120
  return 90
}

// ── insights: comfort zone and misses ────────────────────────────────────

/** Intensity bands for the comfort zone, as % of the max at the time */
export const BANDS: [number, number][] = [[0, 70], [70, 80], [80, 85], [85, 90], [90, 95], [95, 100], [100, 999]]

export interface ComfortBand { from: number; to: number; attempts: number; made: number }
export interface ComfortZone {
  exerciseId: string
  bands: ComfortBand[]
  /** Lower bound of the heaviest band with ≥ 80% made over ≥ 3 attempts (70+), or null */
  comfortFrom: number | null
}

/**
 * Make rate per intensity band for a lift that defines a max. Each set is
 * measured against the best classic single known BEFORE it (records count as
 * older than everything logged when undated), so an old 70% isn't judged
 * against today's max.
 */
export const comfortZone = (
  exerciseId: string,
  style: string | null,
  rows: LiftSetRow[],
  records: { weight: number; reps: number; variant: string; achievedAt: Date | null }[],
): ComfortZone => {
  const bands: ComfortBand[] = BANDS.map(([from, to]) => ({ from, to, attempts: 0, made: 0 }))
  const classicSingles = (r: { reps: number; variant: string }) => {
    const [start, receive] = r.variant ? r.variant.split('|') : [null, null]
    return r.reps === 1 && isClassicVariant(style, start || null, receive || null)
  }
  let best = Math.max(0, ...records.filter((r) => !r.achievedAt && classicSingles(r)).map((r) => r.weight))
  const dated = records.filter((r) => r.achievedAt && classicSingles(r))
  for (const row of [...rows].sort((a, b) => a.date.getTime() - b.date.getTime())) {
    for (const r of dated) if (r.achievedAt! <= row.date) best = Math.max(best, r.weight)
    if (best > 0) {
      const pct = (row.weight / best) * 100
      const band = bands.find((b) => pct >= b.from && pct < b.to)!
      band.attempts += row.reps
      band.made += row.madeReps
    }
    // This set's classic makes raise the max for the sets after it
    if (row.madeReps > 0 && isClassicVariant(style, row.start, row.receive)) best = Math.max(best, row.weight)
  }
  const comfort = [...bands].reverse().find((b) => b.from >= 70 && b.attempts >= 3 && b.made / b.attempts >= 0.8)
  return { exerciseId, bands, comfortFrom: comfort?.from ?? null }
}

export interface MissSummary {
  /** Missed reps in the window */
  missedReps: number
  /** Missed sets by reason ('unmarked' when none was given) */
  byReason: Record<string, number>
  /** Missed sets per lift */
  byLift: { exerciseId: string; missed: number }[]
  /** "Hesitated" misses at a weight that lift had already been made with */
  hesitatedAtKnownWeight: number
}

/** Where and why lifts are missed */
export const missSummary = (rows: (LiftSetRow & { missReason: string | null })[]): MissSummary => {
  const byReason: Record<string, number> = {}
  const byLift = new Map<string, number>()
  let missedReps = 0
  let hesitatedAtKnownWeight = 0
  const madeBefore = new Map<string, number>()
  for (const row of [...rows].sort((a, b) => a.date.getTime() - b.date.getTime())) {
    if (row.madeReps < row.reps) {
      missedReps += row.reps - row.madeReps
      const reason = row.missReason ?? 'unmarked'
      byReason[reason] = (byReason[reason] ?? 0) + 1
      byLift.set(row.exerciseId, (byLift.get(row.exerciseId) ?? 0) + 1)
      if (row.missReason === 'hesitated' && (madeBefore.get(row.exerciseId) ?? 0) >= row.weight) hesitatedAtKnownWeight++
    }
    if (row.madeReps > 0) madeBefore.set(row.exerciseId, Math.max(madeBefore.get(row.exerciseId) ?? 0, row.weight))
  }
  return {
    missedReps,
    byReason,
    byLift: [...byLift.entries()].map(([exerciseId, missed]) => ({ exerciseId, missed })).sort((a, b) => b.missed - a.missed),
    hesitatedAtKnownWeight,
  }
}

// ── logging a session after the fact ─────────────────────────────────────

/** How a lift felt, easiest to hardest */
export const FEELS = ['easy', 'good', 'solid', 'hard', 'max'] as const
export type Feel = typeof FEELS[number]

/** Where a dated max came from: entered by hand, or confirmed from a logged session */
export const MAX_SOURCES = ['tested', 'logged'] as const

/**
 * One set of a row, as the athlete marked it: reps made (all, by default),
 * how it was received, why it was missed, and for a complex which part failed.
 */
export interface SetMark {
  made: number
  receive?: string | null
  miss?: string | null
  /** Complexes: index of the part that was missed (the parts after it weren't attempted) */
  missPart?: number | null
}

/** One logged row: "70 kg × 2 reps × 3 sets", per-set marks or a total made */
export interface LogRow {
  weight: number
  reps: number
  sets: number
  /** Reps made out of reps × sets, when there are no per-set marks (older apps) */
  made?: number
  receive?: string | null
  marks?: SetMark[]
}

export interface ExpandedSet {
  reps: number
  weight: number
  madeReps: number
  receive: string | null
  missReason: string | null
}

/**
 * A row as the sets the database stores. With per-set marks, each set takes
 * its own; without them, made reps are spread from the first set on (a missed
 * rep is usually at the end of a heavy run): 3 × 2 with 5 made → 2, 2, 1.
 */
export const expandRow = (row: LogRow): ExpandedSet[] => {
  if (row.marks && row.marks.length > 0) {
    return Array.from({ length: row.sets }, (_, i) => {
      const mark = row.marks![i] ?? { made: row.reps }
      const madeReps = Math.max(0, Math.min(row.reps, mark.made))
      return {
        reps: row.reps,
        weight: row.weight,
        madeReps,
        receive: mark.receive ?? row.receive ?? null,
        missReason: madeReps < row.reps ? (mark.miss ?? null) : null,
      }
    })
  }
  let left = Math.max(0, Math.min(row.made ?? row.reps * row.sets, row.reps * row.sets))
  return Array.from({ length: row.sets }, () => {
    const madeReps = Math.min(row.reps, left)
    left -= madeReps
    return { reps: row.reps, weight: row.weight, madeReps, receive: row.receive ?? null, missReason: null }
  })
}

/**
 * A complex row (clean + front squat + jerk at one weight) as each part's sets.
 * `row.reps` is how many complexes per set (usually 1); a part's reps are its
 * own count times that. A set that failed: the parts before the missed one
 * were made, the missed part made nothing, and the parts after it weren't
 * attempted, so they get no set at all (an untried jerk isn't a missed jerk).
 */
export const expandComplexRow = (
  row: LogRow,
  parts: { reps: number }[],
): ExpandedSet[][] => {
  const out: ExpandedSet[][] = parts.map(() => [])
  for (let i = 0; i < row.sets; i++) {
    const mark = row.marks?.[i] ?? { made: row.reps }
    const failed = mark.made < row.reps
    const missedAt = failed ? Math.max(0, Math.min(parts.length - 1, mark.missPart ?? parts.length - 1)) : parts.length
    parts.forEach((part, p) => {
      if (p > missedAt) return
      const reps = part.reps * row.reps
      // The missed part made the complexes that were completed before the miss
      const madeReps = p < missedAt ? reps : part.reps * Math.max(0, Math.min(row.reps, mark.made))
      out[p].push({
        reps,
        weight: row.weight,
        madeReps,
        receive: p === missedAt ? (mark.receive ?? null) : null,
        missReason: p === missedAt && madeReps < reps ? (mark.miss ?? null) : null,
      })
    })
  }
  return out
}

/**
 * The session's length isn't asked for (it's logged afterwards); the load
 * model still needs one, so it's estimated: ~2.5 minutes a set, 10–180 min.
 */
export const estimatedDurationSeconds = (totalSets: number): number =>
  Math.min(180, Math.max(10, Math.round(totalSets * 2.5))) * 60

// ── dated maxes ──────────────────────────────────────────────────────────

/** A max the athlete set by hand or confirmed, as stored */
export interface MaxEntry {
  id: string
  base: string
  weight: number
  date: Date
  source: string
  createdAt: Date
}

/** The newest entry per base: the max percentages use. Same day: the one entered last. */
export const latestMaxes = (entries: MaxEntry[]): Partial<Record<LiftBase, Max>> => {
  const out: Partial<Record<LiftBase, Max & { at: number; created: number }>> = {}
  for (const e of entries) {
    const cur = out[e.base as LiftBase]
    const at = e.date.getTime()
    const created = e.createdAt.getTime()
    if (!cur || at > cur.at || (at === cur.at && created > cur.created)) {
      out[e.base as LiftBase] = {
        weight: e.weight, source: e.source === 'tested' ? 'tested' : 'logged', date: e.date, id: e.id, at, created,
      }
    }
  }
  return Object.fromEntries(
    Object.entries(out).map(([base, m]) => [base, { weight: m!.weight, source: m!.source, date: m!.date, id: m!.id }]),
  ) as Partial<Record<LiftBase, Max>>
}

/** One point of a max's story */
export interface MaxPoint {
  weight: number
  date: Date | null
  source: Max['source']
  /** Set for dated entries, so they can be removed */
  id?: string
}

/**
 * How a base's max got where it is, oldest first. With dated entries, those
 * are the story. Without, it's each time a logged (or entered) classic single
 * of the defining lift beat the one before.
 */
export const maxProgression = (
  base: LiftBase,
  entries: MaxEntry[],
  bests: { exerciseId: string; variant: string; reps: number; weight: number; date: Date | null; source: 'logged' | 'record' }[],
  singles: LiftSetRow[],
  liftsById: Map<string, LiftInfo>,
): MaxPoint[] => {
  const mine = entries.filter((e) => e.base === base)
  if (mine.length > 0) {
    return [...mine]
      .sort((a, b) => a.date.getTime() - b.date.getTime() || a.createdAt.getTime() - b.createdAt.getTime())
      .map((e) => ({ weight: e.weight, date: e.date, source: e.source === 'tested' ? 'tested' : 'logged', id: e.id }))
  }
  // The lifts whose classic single proves this base (a C&J also proves the clean and the jerk)
  const proves = (exerciseId: string) => {
    const lift = liftsById.get(exerciseId)
    if (!lift?.definesMax) return false
    return lift.base === base || (lift.base === 'CLEAN_AND_JERK' && (base === 'CLEAN' || base === 'JERK'))
  }
  const points: { weight: number; date: Date | null; source: Max['source'] }[] = []
  for (const b of bests) {
    if (b.source === 'record' && b.reps === 1 && proves(b.exerciseId)) points.push({ weight: b.weight, date: b.date, source: 'record' })
  }
  for (const r of singles) {
    if (r.madeReps < 1 || !proves(r.exerciseId)) continue
    if (!isClassicVariant(liftsById.get(r.exerciseId)!.style, r.start, r.receive)) continue
    points.push({ weight: r.weight, date: r.date, source: 'logged' })
  }
  // Undated records count as older than everything logged
  points.sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0))
  const out: MaxPoint[] = []
  for (const p of points) {
    if (out.length === 0 || p.weight > out[out.length - 1].weight) out.push(p)
  }
  return out
}

/** A heavier classic single than the max the athlete set: offered as the new max after saving */
export interface MaxCandidate {
  base: LiftBase
  weight: number
  previous: number
  previousDate: Date | null
}

/**
 * Which set maxes a just-logged session beat. Only bases with a max the
 * athlete set by hand count: a max read from logged bests moves by itself.
 */
export const maxCandidates = (
  sets: { exerciseId: string; weight: number; madeReps: number; start: string | null; receive: string | null }[],
  setMaxes: Partial<Record<LiftBase, Max>>,
  liftsById: Map<string, LiftInfo>,
): MaxCandidate[] => {
  const heaviest = new Map<LiftBase, number>()
  for (const s of sets) {
    const lift = liftsById.get(s.exerciseId)
    if (!lift?.definesMax || s.madeReps < 1 || !isClassicVariant(lift.style, s.start, s.receive)) continue
    const bases: LiftBase[] = lift.base === 'CLEAN_AND_JERK' ? ['CLEAN_AND_JERK', 'CLEAN', 'JERK'] : [lift.base]
    for (const b of bases) heaviest.set(b, Math.max(heaviest.get(b) ?? 0, s.weight))
  }
  const out: MaxCandidate[] = []
  for (const [base, weight] of heaviest) {
    const current = setMaxes[base]
    if (current && weight > current.weight) {
      out.push({ base, weight, previous: current.weight, previousDate: current.date ?? null })
    }
  }
  return out.sort((a, b) => LIFT_BASES.indexOf(a.base) - LIFT_BASES.indexOf(b.base))
}
