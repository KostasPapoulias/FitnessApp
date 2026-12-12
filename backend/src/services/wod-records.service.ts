import crypto from 'crypto'
import { Prisma } from '@prisma/client'
import prisma from '../lib/prisma'
import { BENCHMARKS, benchmarkByKey, type Benchmark } from './wod-benchmarks'
import {
  checkScore, checkSpec, compareScores, FEEL_RPE, normalizeSpec, wodSetWrites,
  type WodFeel, type WodFormat, type WodScore, type WodSpec,
} from './wod.service'
import { recomputeUserFatigue, rescoreSession } from './fatigue-recompute.service'

/** WODs, database side: the library, saved WODs, and results (each a finished session). */

export class WodError extends Error {}

export interface WodResultSummary {
  id: string
  sessionId: string
  wodId: string | null
  benchmark: string | null
  name: string
  format: WodFormat
  dateTime: Date
  durationSec: number | null
  timeSec: number | null
  rounds: number | null
  reps: number | null
  finished: boolean
  scaled: boolean
  feel: string | null
  mode: string
}

const RESULT_SELECT = {
  id: true, sessionId: true, wodId: true, benchmark: true, name: true, format: true,
  timeSec: true, rounds: true, reps: true, finished: true, scaled: true, feel: true, mode: true,
  session: { select: { dateTime: true, duration: true } },
} satisfies Prisma.WodResultSelect

type ResultRow = Prisma.WodResultGetPayload<{ select: typeof RESULT_SELECT }>

const summarize = (r: ResultRow): WodResultSummary => ({
  id: r.id, sessionId: r.sessionId, wodId: r.wodId, benchmark: r.benchmark, name: r.name,
  format: r.format as WodFormat, dateTime: r.session.dateTime, durationSec: r.session.duration,
  timeSec: r.timeSec, rounds: r.rounds, reps: r.reps, finished: r.finished, scaled: r.scaled,
  feel: r.feel, mode: r.mode,
})

/** The best of a list of results, by the format's rules; Rx beats scaled */
const bestOf = (results: WodResultSummary[]): WodResultSummary | null => {
  let best: WodResultSummary | null = null
  for (const r of results) {
    if (!best) { best = r; continue }
    if (r.scaled !== best.scaled) { if (!r.scaled) best = r; continue }
    if (compareScores(r.format, r, best) > 0) best = r
  }
  return best
}

/** Catalogue exercises by name, for the benchmarks */
const catalogueIdsByName = async (names: string[]): Promise<Map<string, string>> => {
  const rows = await prisma.exercise.findMany({
    where: { name: { in: [...new Set(names)] }, createdByUserId: null },
    select: { id: true, name: true },
  })
  return new Map(rows.map((r) => [r.name, r.id]))
}

/** A benchmark as a spec: names → ids, and the Rx load for the athlete */
const benchmarkSpec = (b: Benchmark, ids: Map<string, string>, female: boolean): WodSpec =>
  normalizeSpec({
    ...b.spec,
    movements: b.spec.movements.map(({ weightKgF, ...m }) => ({
      ...m,
      exerciseId: ids.get(m.name) ?? null,
      weightKg: female && weightKgF != null ? weightKgF : m.weightKg,
    })),
  })

const isFemale = async (userId: string) => {
  const profile = await prisma.userProfile.findUnique({ where: { userId }, select: { gender: true } })
  return profile?.gender?.toLowerCase().trim() === 'female'
}

/**
 * Everything the WOD hub shows: your WODs and the benchmarks, each with your
 * best and how often you've done it, and the latest results.
 */
export const getLibrary = async (userId: string) => {
  const [wods, rows, female, ids] = await Promise.all([
    prisma.wod.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' } }),
    prisma.wodResult.findMany({ where: { userId }, select: RESULT_SELECT, orderBy: { session: { dateTime: 'desc' } } }),
    isFemale(userId),
    catalogueIdsByName(BENCHMARKS.flatMap((b) => b.spec.movements.map((m) => m.name))),
  ])
  const results = rows.map(summarize)
  const stats = (match: (r: WodResultSummary) => boolean) => {
    const done = results.filter(match)
    return { best: bestOf(done), timesDone: done.length, lastDoneAt: done[0]?.dateTime ?? null }
  }
  return {
    mine: wods.map((w) => ({
      id: w.id, name: w.name, format: w.format, spec: w.spec as unknown as WodSpec, source: w.source,
      updatedAt: w.updatedAt, ...stats((r) => r.wodId === w.id),
    })),
    benchmarks: BENCHMARKS.map((b) => ({
      key: b.key, name: b.name, kind: b.kind, format: b.spec.format,
      spec: benchmarkSpec(b, ids, female), ...stats((r) => r.benchmark === b.key),
    })),
    recent: results.slice(0, 20),
  }
}

/** Every movement's exercise must exist and be the catalogue's or the athlete's own */
const checkExercises = async (userId: string, spec: WodSpec) => {
  const ids = [...new Set(spec.movements.map((m) => m.exerciseId).filter((x): x is string => !!x))]
  if (!ids.length) return
  const found = await prisma.exercise.count({
    where: { id: { in: ids }, OR: [{ createdByUserId: null }, { createdByUserId: userId }] },
  })
  if (found !== ids.length) throw new WodError('An exercise in this WOD was not found.')
}

const validSpec = async (userId: string, raw: WodSpec): Promise<WodSpec> => {
  const spec = normalizeSpec(raw)
  const problem = checkSpec(spec)
  if (problem) throw new WodError(problem)
  await checkExercises(userId, spec)
  return spec
}

export const saveWod = async (userId: string, input: { name: string; spec: WodSpec; source?: string }) => {
  const spec = await validSpec(userId, input.spec)
  return prisma.wod.create({
    data: {
      userId, name: input.name.trim(), format: spec.format, spec: spec as unknown as Prisma.InputJsonValue,
      source: input.source ?? 'manual',
    },
  })
}

/** null when it isn't the athlete's */
export const updateWod = async (userId: string, id: string, input: { name: string; spec: WodSpec }) => {
  const owned = await prisma.wod.findFirst({ where: { id, userId }, select: { id: true } })
  if (!owned) return null
  const spec = await validSpec(userId, input.spec)
  return prisma.wod.update({
    where: { id },
    data: { name: input.name.trim(), format: spec.format, spec: spec as unknown as Prisma.InputJsonValue },
  })
}

/** Its results stay (they keep their own copy of the spec); false when it isn't the athlete's */
export const deleteWod = async (userId: string, id: string): Promise<boolean> => {
  const { count } = await prisma.wod.deleteMany({ where: { id, userId } })
  return count > 0
}

export interface LogResultInput extends WodScore {
  wodId?: string | null
  benchmark?: string | null
  name: string
  spec: WodSpec
  mode: 'live' | 'logged'
  dateTime: Date
  durationSec: number
  scaled?: boolean
  feel?: WodFeel | null
  notes?: string | null
  save?: boolean
}

/**
 * Log a done WOD: a finished session with one SetWOD per movement (what
 * fatigue reads) and the WodResult (the score). One transaction, then fatigue
 * is rescored like an edited past session. Answers with the result and the
 * best from before it, so the app can say "new best".
 */
export const logResult = async (userId: string, input: LogResultInput) => {
  const spec = await validSpec(userId, input.spec)
  const score: WodScore = {
    timeSec: input.timeSec ?? null, rounds: input.rounds ?? null, reps: input.reps ?? null,
    finished: spec.format === 'fortime' ? input.finished !== false : true,
  }
  const scoreProblem = checkScore(spec.format, score)
  if (scoreProblem) throw new WodError(scoreProblem)

  let wodId = input.wodId ?? null
  if (wodId && !(await prisma.wod.findFirst({ where: { id: wodId, userId }, select: { id: true } }))) {
    throw new WodError('That WOD was not found.')
  }
  const benchmark = input.benchmark && benchmarkByKey(input.benchmark) ? input.benchmark : null

  const writes = wodSetWrites(spec, score, input.durationSec)
  const rpe = input.feel ? FEEL_RPE[input.feel] : null

  const previous = (wodId || benchmark)
    ? (await prisma.wodResult.findMany({
        where: { userId, ...(wodId ? { wodId } : { benchmark }) },
        select: RESULT_SELECT,
      })).map(summarize)
    : []

  const created = await prisma.$transaction(async (tx) => {
    if (!wodId && !benchmark && input.save) {
      const saved = await tx.wod.create({
        data: { userId, name: input.name.trim(), format: spec.format, spec: spec as unknown as Prisma.InputJsonValue },
      })
      wodId = saved.id
    }
    const session = await tx.workoutSession.create({
      data: { userId, dateTime: input.dateTime, duration: input.durationSec, notes: input.notes?.trim() || null },
    })
    // One exercise per movement that has one; the same exercise twice (Murph's runs) is two
    for (const [i, w] of writes.entries()) {
      await tx.workoutExercise.create({
        data: {
          sessionId: session.id,
          exerciseId: w.exerciseId,
          orderIndex: i + 1,
          sets: {
            create: [{
              setNumber: 1,
              setType: 'WOD',
              rpe,
              wod: { create: { reps: w.reps, rounds: w.rounds, weight: w.weight, distance: w.distanceKm, time: w.time } },
            }],
          },
        },
      })
    }
    return tx.wodResult.create({
      data: {
        id: crypto.randomUUID(), userId, sessionId: session.id, wodId, benchmark,
        name: input.name.trim(), format: spec.format, spec: spec as unknown as Prisma.InputJsonValue,
        mode: input.mode, scaled: input.scaled ?? false, feel: input.feel ?? null,
        timeSec: score.timeSec ?? null, rounds: score.rounds ?? null, reps: score.reps ?? null,
        finished: score.finished !== false, notes: input.notes?.trim() || null,
      },
      select: RESULT_SELECT,
    })
  }, { timeout: 20_000, maxWait: 10_000 })

  await rescoreSession(userId, created.sessionId)
  await recomputeUserFatigue(userId)

  const result = summarize(created)
  const previousBest = bestOf(previous)
  const isBest = previous.length > 0 && bestOf([...previous, result])?.id === result.id
  return { result, previousBest, isBest }
}

/** Every result of one saved WOD or benchmark, newest first, with the best marked */
export const getResults = async (userId: string, by: { wodId?: string; benchmark?: string }) => {
  if (!by.wodId && !by.benchmark) return { results: [], bestId: null }
  const rows = await prisma.wodResult.findMany({
    where: { userId, ...(by.wodId ? { wodId: by.wodId } : { benchmark: by.benchmark }) },
    select: RESULT_SELECT,
    orderBy: { session: { dateTime: 'desc' } },
  })
  const results = rows.map(summarize)
  return { results, bestId: bestOf(results)?.id ?? null }
}
