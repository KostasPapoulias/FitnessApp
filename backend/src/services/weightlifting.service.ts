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
  /** record / logged: known. estimate: derived from another max (see `from`). */
  source: 'record' | 'logged' | 'estimate'
  from?: LiftBase
  date?: Date | null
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
