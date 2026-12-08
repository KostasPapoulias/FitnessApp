/**
 * The database side of weightlifting: reading logged lift sets and records,
 * and turning them into bests, maxes and per-lift history. The rules
 * themselves are pure, in weightlifting.service.ts.
 */

import prisma from '../lib/prisma'
import {
  Best, computeBests, detectPrs, Experience, fillMaxes, knownMaxes, LiftBase, LiftInfo,
  LiftSetRow, Max, PrResult, STRENGTH_BASES, StrengthBase, variantKey,
} from './weightlifting.service'

/** Every exercise that is part of weightlifting training, by id. */
export const liftCatalogue = async (): Promise<Map<string, LiftInfo & { name: string }>> => {
  const rows = await prisma.exercise.findMany({
    where: { liftBase: { not: null }, createdByUserId: null },
    select: { id: true, name: true, liftBase: true, liftStyle: true, liftMeta: true },
  })
  return new Map(rows.map((r) => [r.id, {
    base: r.liftBase as LiftBase,
    style: r.liftStyle,
    name: r.name,
    definesMax: (r.liftMeta as { max?: boolean } | null)?.max === true,
  }]))
}

/**
 * The athlete's logged weightlifting sets: STRENGTH sets with a lift detail.
 * Unfinished sessions count too, so a PR earlier in today's session is the bar
 * for the next set.
 */
export const loadLiftRows = async (
  userId: string,
  exerciseIds?: string[],
  excludeSetId?: string,
): Promise<(LiftSetRow & { sessionId: string; setNumber: number; missReason: string | null })[]> => {
  const sets = await prisma.workoutSet.findMany({
    where: {
      lift: { isNot: null },
      strength: { isNot: null },
      ...(excludeSetId ? { id: { not: excludeSetId } } : {}),
      workoutExercise: {
        session: { userId },
        ...(exerciseIds ? { exerciseId: { in: exerciseIds } } : {}),
      },
    },
    select: {
      id: true,
      setNumber: true,
      lift: { select: { madeReps: true, start: true, receive: true, missReason: true } },
      strength: { select: { reps: true, weight: true } },
      workoutExercise: {
        select: { exerciseId: true, session: { select: { id: true, dateTime: true } } },
      },
    },
  })
  return sets.map((s) => ({
    setId: s.id,
    setNumber: s.setNumber,
    sessionId: s.workoutExercise.session.id,
    exerciseId: s.workoutExercise.exerciseId,
    start: s.lift!.start,
    receive: s.lift!.receive,
    reps: s.strength!.reps,
    madeReps: s.lift!.madeReps,
    missReason: s.lift!.missReason,
    weight: s.strength!.weight,
    date: s.workoutExercise.session.dateTime,
  }))
}

const loadRecords = (userId: string, exerciseIds?: string[]) =>
  prisma.liftRecord.findMany({
    where: { userId, ...(exerciseIds ? { exerciseId: { in: exerciseIds } } : {}) },
    select: { exerciseId: true, variant: true, reps: true, weight: true, achievedAt: true },
  })

/**
 * Whether a just-logged set beats the athlete's bests. Compared against every
 * OTHER set and record, so re-logging a set never competes with itself.
 */
export const prsForSet = async (
  userId: string,
  set: { setId: string; exerciseId: string; start: string | null; receive: string | null; reps: number; madeReps: number; weight: number },
): Promise<PrResult[]> => {
  const [rows, records] = await Promise.all([
    loadLiftRows(userId, [set.exerciseId], set.setId),
    loadRecords(userId, [set.exerciseId]),
  ])
  return detectPrs({ ...set, date: new Date() }, computeBests(rows, records))
}

export interface WeightliftingSummary {
  experience: Experience | null
  /** Known maxes plus estimates for the rest (marked `source: 'estimate'`). */
  maxes: Partial<Record<LiftBase, Max>>
  bests: Best[]
  /** What the athlete entered by hand, to prefill the setup screen */
  records: { exerciseId: string; variant: string; reps: number; weight: number; achievedAt: Date | null }[]
}

/** Experience, maxes and bests: what the weightlifting screens open with. */
export const getWeightliftingSummary = async (userId: string): Promise<WeightliftingSummary> => {
  const lifts = await liftCatalogue()
  // The lifts whose rep-based strength estimate can stand in for a max
  const strengthIds = [...lifts.entries()]
    .filter(([, l]) => l.definesMax && (STRENGTH_BASES as readonly string[]).includes(l.base))
    .map(([id]) => id)

  const [profile, rows, records, squatEstimates] = await Promise.all([
    prisma.weightliftingProfile.findUnique({ where: { userId } }),
    loadLiftRows(userId, [...lifts.keys()]),
    loadRecords(userId),
    prisma.exerciseStrengthEstimate.findMany({
      where: { userId, exerciseId: { in: strengthIds } },
      select: { exerciseId: true, e1rm: true },
    }),
  ])

  const bests = computeBests(rows, records)
  const strength: Partial<Record<StrengthBase, number>> = {}
  for (const e of squatEstimates) {
    const base = lifts.get(e.exerciseId)?.base as StrengthBase | undefined
    if (base && (STRENGTH_BASES as readonly string[]).includes(base)) strength[base] = Math.max(strength[base] ?? 0, e.e1rm)
  }

  const experience = (profile?.experience as Experience | undefined) ?? null
  // Without an answer, estimates assume the middle: neither flattering nor harsh
  const maxes = fillMaxes(knownMaxes(bests, lifts, strength), experience ?? 'intermediate')

  return { experience, maxes, bests, records }
}

/**
 * Save the setup answers. A record with no weight is removed, so clearing a
 * field in setup clears the record.
 */
export const saveWeightliftingProfile = async (
  userId: string,
  input: {
    experience: Experience
    records: { exerciseId: string; start?: string | null; receive?: string | null; reps?: number; weight: number | null; achievedAt?: string | null }[]
  },
): Promise<void> => {
  await prisma.$transaction([
    prisma.weightliftingProfile.upsert({
      where: { userId },
      update: { experience: input.experience },
      create: { userId, experience: input.experience },
    }),
    ...input.records.map((r) => {
      const key = {
        userId,
        exerciseId: r.exerciseId,
        variant: variantKey(r.start, r.receive),
        reps: r.reps ?? 1,
      }
      if (r.weight == null || r.weight <= 0) {
        return prisma.liftRecord.deleteMany({ where: key })
      }
      const achievedAt = r.achievedAt ? new Date(r.achievedAt) : null
      return prisma.liftRecord.upsert({
        where: { userId_exerciseId_variant_reps: key },
        update: { weight: r.weight, achievedAt },
        create: { ...key, weight: r.weight, achievedAt },
      })
    }),
  ])
}

export interface LiftHistorySession {
  sessionId: string
  date: Date
  sets: {
    setNumber: number
    weight: number
    reps: number
    madeReps: number
    start: string | null
    receive: string | null
    missReason: string | null
    /** Rep counts this set set a new best for at the time ({ reps, previous }) */
    prs: { reps: number; previous: number | null }[]
  }[]
}

/**
 * One lift's story: its current bests, and every session it was trained in
 * (newest first), with the sets that were PRs at the time marked.
 */
export const getLiftHistory = async (
  userId: string,
  exerciseId: string,
  limit = 40,
): Promise<{ bests: Best[]; sessions: LiftHistorySession[] }> => {
  const [rows, records] = await Promise.all([
    loadLiftRows(userId, [exerciseId]),
    loadRecords(userId, [exerciseId]),
  ])

  // Replay history oldest first, so each set is judged against what came before it.
  // Records without a date count as older than everything logged.
  const ordered = [...rows].sort((a, b) =>
    a.date.getTime() - b.date.getTime() || a.setNumber - b.setNumber)
  const undated = records.filter((r) => !r.achievedAt)
  const dated = records.filter((r) => r.achievedAt)
  const seen: LiftSetRow[] = []
  const prsBySet = new Map<string, { reps: number; previous: number | null }[]>()
  for (const row of ordered) {
    const recordsSoFar = [...undated, ...dated.filter((r) => r.achievedAt! <= row.date)]
    const prs = detectPrs(row, computeBests(seen, recordsSoFar))
    if (prs.length) prsBySet.set(row.setId, prs.map((p) => ({ reps: p.reps, previous: p.previous })))
    seen.push(row)
  }

  const sessions = new Map<string, LiftHistorySession>()
  for (const row of [...ordered].reverse()) {
    let session = sessions.get(row.sessionId)
    if (!session) {
      if (sessions.size >= limit) continue
      session = { sessionId: row.sessionId, date: row.date, sets: [] }
      sessions.set(row.sessionId, session)
    }
    session.sets.push({
      setNumber: row.setNumber,
      weight: row.weight,
      reps: row.reps,
      madeReps: row.madeReps,
      start: row.start,
      receive: row.receive,
      missReason: row.missReason,
      prs: prsBySet.get(row.setId) ?? [],
    })
  }
  for (const s of sessions.values()) s.sets.sort((a, b) => a.setNumber - b.setNumber)

  return { bests: computeBests(rows, records), sessions: [...sessions.values()] }
}
