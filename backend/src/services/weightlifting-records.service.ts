/**
 * The database side of weightlifting: reading logged lift sets and records,
 * and turning them into bests, maxes and per-lift history. The rules
 * themselves are pure, in weightlifting.service.ts.
 */

import crypto from 'node:crypto'
import prisma from '../lib/prisma'
import {
  Best, comfortZone, computeBests, detectPrs, estimatedDurationSeconds, ExpandedSet, expandComplexRow, expandRow,
  Experience, fillMaxes, knownMaxes, latestMaxes, LIFT_BASES, LiftBase, LiftInfo, LiftSetRow, LogRow, Max,
  MaxCandidate, maxCandidates, MaxEntry, MaxPoint, maxProgression, missSummary, PrResult, STRENGTH_BASES,
  StrengthBase, variantKey,
} from './weightlifting.service'
import { recomputeStrengthEstimates, recomputeUserFatigue, rescoreSession } from './fatigue-recompute.service'

/** Every exercise that is part of weightlifting training, by id, with its preset start / planned receive. */
export const liftCatalogue = async (): Promise<Map<string, LiftInfo & { name: string; start: string | null; receive: string | null }>> => {
  const rows = await prisma.exercise.findMany({
    where: { liftBase: { not: null }, createdByUserId: null },
    select: { id: true, name: true, liftBase: true, liftStyle: true, liftMeta: true },
  })
  return new Map(rows.map((r) => [r.id, {
    base: r.liftBase as LiftBase,
    style: r.liftStyle,
    name: r.name,
    definesMax: (r.liftMeta as { max?: boolean } | null)?.max === true,
    start: (r.liftMeta as { start?: string } | null)?.start ?? null,
    receive: (r.liftMeta as { receive?: string } | null)?.receive ?? null,
  }]))
}

// ── the athlete's own lift list ──────────────────────────────────────────

export const LIST_STATES = ['hidden', 'added'] as const
export type ListState = typeof LIST_STATES[number]

/** Catalogue lifts the athlete hid, and the other exercises they added, by id */
export const getLiftList = async (userId: string): Promise<{ hidden: string[]; added: string[] }> => {
  const rows = await prisma.liftListItem.findMany({ where: { userId }, select: { exerciseId: true, state: true } })
  return {
    hidden: rows.filter((r) => r.state === 'hidden').map((r) => r.exerciseId),
    added: rows.filter((r) => r.state === 'added').map((r) => r.exerciseId),
  }
}

/**
 * Every exercise the athlete can log as a lift: the catalogue's lifts (with
 * their rules), plus the ones they added (no options, no base: own max).
 * Hidden lifts stay loggable, so an old session or a "copy last time" still works.
 */
export const loggableLifts = async (userId: string) => {
  const [lifts, list] = await Promise.all([liftCatalogue(), getLiftList(userId)])
  const added = new Set(list.added.filter((id) => !lifts.has(id)))
  return { lifts, added, has: (id: string) => lifts.has(id) || added.has(id), ids: [...lifts.keys(), ...added] }
}

/**
 * Why an exercise can't take that state, or null. Hidden: only a catalogue
 * lift. Added: a strength exercise outside the catalogue's lifts, shared or
 * the athlete's own (logged as weight × reps, so nothing timed or bodyweight).
 */
export const checkListChange = async (userId: string, exerciseId: string, state: ListState | 'default'): Promise<string | null> => {
  if (state === 'default') return null
  const lifts = await liftCatalogue()
  if (state === 'hidden') return lifts.has(exerciseId) ? null : 'Only a weightlifting lift can be hidden.'
  if (lifts.has(exerciseId)) return 'This lift is already in the list.'
  const exercise = await prisma.exercise.findFirst({
    where: { id: exerciseId, OR: [{ createdByUserId: null }, { createdByUserId: userId }] },
    select: { modality: { select: { name: true } } },
  })
  if (!exercise) return 'Exercise not found'
  return exercise.modality.name === 'Strength' ? null : 'Only a strength exercise can be added.'
}

/** Hide, add, or put back as the catalogue has it ('default' removes the row) */
export const setLiftListState = async (userId: string, exerciseId: string, state: ListState | 'default'): Promise<void> => {
  const key = { userId_exerciseId: { userId, exerciseId } }
  if (state === 'default') {
    await prisma.liftListItem.deleteMany({ where: { userId, exerciseId } })
    return
  }
  await prisma.liftListItem.upsert({ where: key, update: { state }, create: { userId, exerciseId, state } })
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
  /**
   * The max per base: the latest one the athlete set (Maxes screen), else
   * known from bests, else an estimate (marked `source: 'estimate'`).
   */
  maxes: Partial<Record<LiftBase, Max>>
  /** How each known max got there, oldest first (step chart, "+2 since Sep") */
  maxHistory: Partial<Record<LiftBase, MaxPoint[]>>
  bests: Best[]
  /** What the athlete entered by hand, to prefill the setup screen */
  records: { exerciseId: string; variant: string; reps: number; weight: number; achievedAt: Date | null }[]
  /** The athlete's cue per lift, by exercise id */
  cues: Record<string, string>
  /** The athlete's own list: catalogue lifts hidden, other exercises added (ids) */
  list: { hidden: string[]; added: string[] }
}

const loadMaxEntries = (userId: string): Promise<MaxEntry[]> =>
  prisma.liftMax.findMany({
    where: { userId },
    select: { id: true, base: true, weight: true, date: true, source: true, createdAt: true },
  })

/** Experience, maxes and bests: what the weightlifting screens open with. */
export const getWeightliftingSummary = async (userId: string): Promise<WeightliftingSummary> => {
  const { lifts, ids } = await loggableLifts(userId)
  // The lifts whose rep-based strength estimate can stand in for a max
  const strengthIds = [...lifts.entries()]
    .filter(([, l]) => l.definesMax && (STRENGTH_BASES as readonly string[]).includes(l.base))
    .map(([id]) => id)

  const [profile, rows, records, squatEstimates, cues, entries, list] = await Promise.all([
    prisma.weightliftingProfile.findUnique({ where: { userId } }),
    // Added exercises too: their best single is their own max
    loadLiftRows(userId, ids),
    loadRecords(userId),
    prisma.exerciseStrengthEstimate.findMany({
      where: { userId, exerciseId: { in: strengthIds } },
      select: { exerciseId: true, e1rm: true },
    }),
    getCues(userId),
    loadMaxEntries(userId),
    getLiftList(userId),
  ])

  const bests = computeBests(rows, records)
  const strength: Partial<Record<StrengthBase, number>> = {}
  for (const e of squatEstimates) {
    const base = lifts.get(e.exerciseId)?.base as StrengthBase | undefined
    if (base && (STRENGTH_BASES as readonly string[]).includes(base)) strength[base] = Math.max(strength[base] ?? 0, e.e1rm)
  }

  const experience = (profile?.experience as Experience | undefined) ?? null
  // A max the athlete set wins over one read from bests; the rest are estimated.
  // Without an answer, estimates assume the middle: neither flattering nor harsh
  const known = { ...knownMaxes(bests, lifts, strength), ...latestMaxes(entries) }
  const maxes = fillMaxes(known, experience ?? 'intermediate')

  const maxHistory: Partial<Record<LiftBase, MaxPoint[]>> = {}
  for (const base of LIFT_BASES) {
    if (!known[base]) continue
    const points = maxProgression(base, entries, bests, rows, lifts)
    if (points.length > 0) maxHistory[base] = points
  }

  return { experience, maxes, maxHistory, bests, records, cues, list }
}

/** Set a dated max for a base (past dates allowed). It becomes the max if it's the newest. */
export const addMax = async (
  userId: string,
  input: { base: LiftBase; weight: number; date: Date; source: 'tested' | 'logged' },
): Promise<void> => {
  await prisma.liftMax.create({ data: { userId, ...input } })
}

/** Remove one of the athlete's dated maxes; false when it isn't theirs */
export const removeMax = async (userId: string, id: string): Promise<boolean> => {
  const { count } = await prisma.liftMax.deleteMany({ where: { id, userId } })
  return count > 0
}

/**
 * A lift's own max, for lifts whose percentages don't come from a base (a
 * good morning, an RDL, a press): kept as its 1-rep record.
 */
export const setOwnMax = async (userId: string, exerciseId: string, weight: number, date: Date | null): Promise<void> => {
  const key = { userId, exerciseId, variant: '', reps: 1 }
  await prisma.liftRecord.upsert({
    where: { userId_exerciseId_variant_reps: key },
    update: { weight, achievedAt: date },
    create: { ...key, weight, achievedAt: date },
  })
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
  /** How the lift felt that day, if marked */
  feel: string | null
  /** The max its percentages were read against when it was logged */
  maxKg: number | null
  /** When it was part of a complex: the parts, in order */
  complex: { exerciseId: string; reps: number }[] | null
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
  limit = 300,
): Promise<{ bests: Best[]; sessions: LiftHistorySession[] }> => {
  const [rows, records, details] = await Promise.all([
    loadLiftRows(userId, [exerciseId]),
    loadRecords(userId, [exerciseId]),
    prisma.workoutExercise.findMany({
      where: { exerciseId, session: { userId } },
      select: { sessionId: true, liftFeel: true, liftMax: true, liftComplex: true },
    }),
  ])
  const detail = new Map(details.map((d) => [d.sessionId, d]))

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
      const d = detail.get(row.sessionId)
      session = {
        sessionId: row.sessionId,
        date: row.date,
        feel: d?.liftFeel ?? null,
        maxKg: d?.liftMax ?? null,
        complex: complexParts(d?.liftComplex),
        sets: [],
      }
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

export interface RecentSession {
  exerciseId: string
  sessionId: string
  date: Date
  sets: { setNumber: number; weight: number; reps: number; madeReps: number }[]
}

/**
 * Each lift's most recent session: the sets, in order. What "last time" on
 * the plan screen is built from. Lifts never trained are left out.
 */
export const getRecentSessions = async (userId: string, exerciseIds: string[]): Promise<RecentSession[]> => {
  if (exerciseIds.length === 0) return []
  const rows = await loadLiftRows(userId, exerciseIds)
  const latest = new Map<string, { sessionId: string; date: Date }>()
  for (const r of rows) {
    const seen = latest.get(r.exerciseId)
    if (!seen || r.date > seen.date) latest.set(r.exerciseId, { sessionId: r.sessionId, date: r.date })
  }
  return [...latest.entries()].map(([exerciseId, { sessionId, date }]) => ({
    exerciseId,
    sessionId,
    date,
    sets: rows
      .filter((r) => r.exerciseId === exerciseId && r.sessionId === sessionId)
      .sort((a, b) => a.setNumber - b.setNumber)
      .map((r) => ({ setNumber: r.setNumber, weight: r.weight, reps: r.reps, madeReps: r.madeReps })),
  }))
}

// ── insights and cues ────────────────────────────────────────────────────

/** How far back the insights look */
const INSIGHT_DAYS = 120

/**
 * Comfort zone per competition lift, and where and why misses happen, over
 * the last INSIGHT_DAYS.
 */
export const getInsights = async (userId: string) => {
  const lifts = await liftCatalogue()
  const since = new Date(Date.now() - INSIGHT_DAYS * 24 * 3600 * 1000)
  const [rows, records] = await Promise.all([
    loadLiftRows(userId, [...lifts.keys()]),
    prisma.liftRecord.findMany({
      where: { userId },
      select: { exerciseId: true, variant: true, reps: true, weight: true, achievedAt: true },
    }),
  ])
  const recent = rows.filter((r) => r.date >= since)
  const competition = [...lifts.entries()].filter(([, l]) =>
    l.definesMax && ['SNATCH', 'CLEAN', 'JERK', 'CLEAN_AND_JERK'].includes(l.base))

  return {
    days: INSIGHT_DAYS,
    comfort: competition.map(([id, l]) =>
      // The whole history sets the max at each point; only recent sets are counted
      comfortZoneSince(id, l.style, rows.filter((r) => r.exerciseId === id), records.filter((r) => r.exerciseId === id), since)),
    misses: missSummary(recent),
  }
}

/** comfortZone over recent sets, with older sets still raising the max they're judged against */
const comfortZoneSince = (
  exerciseId: string,
  style: string | null,
  rows: LiftSetRow[],
  records: { weight: number; reps: number; variant: string; achievedAt: Date | null }[],
  since: Date,
) => {
  // Older made singles act as records dated when they happened
  const older = rows.filter((r) => r.date < since && r.madeReps > 0)
    .map((r) => ({ weight: r.weight, reps: 1, variant: variantKey(r.start, r.receive), achievedAt: r.date }))
  return comfortZone(exerciseId, style, rows.filter((r) => r.date >= since), [...records, ...older])
}

export const getCues = async (userId: string): Promise<Record<string, string>> => {
  const rows = await prisma.liftCue.findMany({ where: { userId }, select: { exerciseId: true, cue: true } })
  return Object.fromEntries(rows.map((r) => [r.exerciseId, r.cue]))
}

/** Set a lift's cue; an empty cue removes it */
export const setCue = async (userId: string, exerciseId: string, cue: string): Promise<void> => {
  const text = cue.trim()
  if (!text) {
    await prisma.liftCue.deleteMany({ where: { userId, exerciseId } })
    return
  }
  await prisma.liftCue.upsert({
    where: { userId_exerciseId: { userId, exerciseId } },
    update: { cue: text },
    create: { userId, exerciseId, cue: text },
  })
}

/** The parts of a stored complex, or null */
const complexParts = (json: unknown): { exerciseId: string; reps: number }[] | null => {
  const parts = (json as { parts?: unknown } | null)?.parts
  return Array.isArray(parts) ? (parts as { exerciseId: string; reps: number }[]) : null
}

// ── the weightlifting home: recent sessions ──────────────────────────────

export interface OverviewSession {
  sessionId: string
  date: Date
  /** Session RPE (the athlete's, or from the sets) */
  rpe: number | null
  note: string | null
  lifts: {
    exerciseId: string
    feel: string | null
    maxKg: number | null
    complex: { id: string; parts: { exerciseId: string; reps: number }[] } | null
    sets: { weight: number; reps: number; madeReps: number; receive: string | null; missReason: string | null }[]
  }[]
}

/**
 * The athlete's weightlifting sessions of the last `days`, newest first, with
 * every lift set. What the home's week, lift list and recent sessions, and the
 * log's "copy last time", are worked out from.
 */
export const getOverview = async (userId: string, days = 180, limit = 80): Promise<OverviewSession[]> => {
  const { ids } = await loggableLifts(userId)
  const since = new Date(Date.now() - days * 24 * 3600 * 1000)
  const sessions = await prisma.workoutSession.findMany({
    where: {
      userId,
      dateTime: { gte: since },
      workoutExercises: { some: { exerciseId: { in: ids }, sets: { some: { lift: { isNot: null } } } } },
    },
    orderBy: { dateTime: 'desc' },
    take: limit,
    select: {
      id: true,
      dateTime: true,
      avgRpe: true,
      notes: true,
      workoutExercises: {
        where: { exerciseId: { in: ids } },
        orderBy: { orderIndex: 'asc' },
        select: {
          exerciseId: true,
          liftFeel: true,
          liftMax: true,
          liftComplex: true,
          sets: {
            where: { lift: { isNot: null }, strength: { isNot: null } },
            orderBy: { setNumber: 'asc' },
            select: {
              strength: { select: { reps: true, weight: true } },
              lift: { select: { madeReps: true, receive: true, missReason: true } },
            },
          },
        },
      },
    },
  })
  return sessions.map((s) => ({
    sessionId: s.id,
    date: s.dateTime,
    rpe: s.avgRpe ? Math.round(s.avgRpe * 2) / 2 : null,
    note: s.notes,
    lifts: s.workoutExercises.filter((e) => e.sets.length > 0).map((e) => {
      const c = e.liftComplex as { id?: string; parts?: { exerciseId: string; reps: number }[] } | null
      return {
        exerciseId: e.exerciseId,
        feel: e.liftFeel,
        maxKg: e.liftMax,
        complex: c?.id && Array.isArray(c.parts) ? { id: c.id, parts: c.parts } : null,
        sets: e.sets.map((set) => ({
          weight: set.strength!.weight,
          reps: set.strength!.reps,
          madeReps: set.lift!.madeReps,
          receive: set.lift!.receive,
          missReason: set.lift!.missReason,
        })),
      }
    }),
  }))
}

// ── logging a whole session after the fact ───────────────────────────────

/** One card of the log: a lift, or a complex of 2–4 lifts done as one set */
export interface LogEntry {
  /** The lift; for a complex, its parts instead */
  exerciseId?: string
  complex?: { parts: { exerciseId: string; reps: number }[] }
  feel?: string | null
  /** The max its percentages were read against */
  maxKg?: number | null
  note?: string | null
  rows: LogRow[]
}

export interface LogInput {
  /** When it happened (the client sends today's time, or a past day) */
  dateTime: Date
  /** Session RPE, 1–10, stored on every set so the load model uses it */
  rpe?: number | null
  /** kg, saved as a weight measurement on the session's day */
  bodyweight?: number | null
  note?: string | null
  lifts: LogEntry[]
}

/** What the database gets per exercise: a log card, or one part of a complex card */
interface ExerciseWrite {
  exerciseId: string
  feel: string | null
  maxKg: number | null
  note: string | null
  complex: { id: string; parts: { exerciseId: string; reps: number }[] } | null
  sets: ExpandedSet[]
}

/** A log as the exercises and sets to store, complexes split into their parts */
export const logToWrites = (lifts: LogEntry[], newId: () => string): ExerciseWrite[] =>
  lifts.flatMap((entry): ExerciseWrite[] => {
    const common = { feel: entry.feel ?? null, maxKg: entry.maxKg ?? null, note: entry.note?.trim() || null }
    if (entry.complex) {
      const parts = entry.complex.parts
      const complex = { id: newId(), parts }
      const perPart: ExpandedSet[][] = parts.map(() => [])
      for (const row of entry.rows) {
        expandComplexRow(row, parts).forEach((sets, p) => perPart[p].push(...sets))
      }
      return parts.map((part, p) => ({ exerciseId: part.exerciseId, ...common, complex, sets: perPart[p] }))
        .filter((w) => w.sets.length > 0)
    }
    return [{ exerciseId: entry.exerciseId!, ...common, complex: null, sets: entry.rows.flatMap(expandRow) }]
  })

/**
 * Save a weightlifting session logged after training, in one go: the
 * session on its own date, every row expanded into sets (complexes into each
 * part's sets), then scored the way an edited past session is, so fatigue
 * lands on the day it happened rather than now. Answers with the bests it
 * beat (against everything logged before), and the maxes the athlete set
 * that a made single went past ("new snatch max?").
 * Lifts must already be checked (the controller does, with loggableLifts).
 */
export const logSession = async (
  userId: string,
  input: LogInput,
): Promise<{ sessionId: string; prs: (PrResult & { exerciseId: string })[]; maxCandidates: MaxCandidate[] }> => {
  const lifts = await liftCatalogue()
  const writes = logToWrites(input.lifts, () => crypto.randomUUID())
  const exerciseIds = [...new Set(writes.map((w) => w.exerciseId))]
  const totalSets = input.lifts.reduce((n, l) => n + l.rows.reduce((m, r) => m + r.sets, 0), 0)

  const [before, records, entries] = await Promise.all([
    loadLiftRows(userId, exerciseIds),
    loadRecords(userId, exerciseIds),
    loadMaxEntries(userId),
  ])
  // How a stored set is received: lifts with options keep their start and the receive marked.
  // An added exercise isn't in the catalogue: no options
  const startOf = (exerciseId: string) => {
    const lift = lifts.get(exerciseId)
    return lift?.style ? lift.start : null
  }
  const receiveOf = (exerciseId: string, receive: string | null) => {
    const lift = lifts.get(exerciseId)
    return lift?.style ? (receive ?? lift.receive) : null
  }

  const session = await prisma.$transaction(async (tx) => {
    const created = await tx.workoutSession.create({
      data: {
        userId,
        dateTime: input.dateTime,
        duration: estimatedDurationSeconds(totalSets),
        notes: input.note?.trim() || null,
      },
    })
    for (const [i, w] of writes.entries()) {
      // One nested create per exercise: its sets and their details together
      await tx.workoutExercise.create({
        data: {
          sessionId: created.id,
          exerciseId: w.exerciseId,
          orderIndex: i + 1,
          notes: w.note,
          liftFeel: w.feel,
          liftMax: w.maxKg,
          liftComplex: w.complex ?? undefined,
          sets: {
            create: w.sets.map((s, n) => ({
              setNumber: n + 1,
              setType: 'STRENGTH' as const,
              rpe: input.rpe ?? null,
              strength: { create: { reps: s.reps, weight: s.weight } },
              lift: {
                create: {
                  madeReps: s.madeReps,
                  start: startOf(w.exerciseId),
                  receive: receiveOf(w.exerciseId, s.receive),
                  missReason: s.missReason,
                },
              },
            })),
          },
        },
      })
    }
    if (input.bodyweight) {
      await tx.biometric.create({
        data: { userId, type: 'WEIGHT', value: input.bodyweight, measuredAt: input.dateTime, source: 'weightlifting' },
      })
    }
    return created
  }, { timeout: 20_000, maxWait: 10_000 })

  // Score it like an edited past session: fatigue on its own date, then rebuilt
  const scored = await rescoreSession(userId, session.id)
  await Promise.all([recomputeUserFatigue(userId), recomputeStrengthEstimates(userId, scored)])

  // New bests: each set against everything before this session, and the sets before it in this log
  const prs: (PrResult & { exerciseId: string })[] = []
  const stored: { exerciseId: string; weight: number; madeReps: number; start: string | null; receive: string | null }[] = []
  const seenBy = new Map<string, LiftSetRow[]>()
  for (const w of writes) {
    const seen = seenBy.get(w.exerciseId) ?? (before.filter((r) => r.exerciseId === w.exerciseId) as LiftSetRow[])
    seenBy.set(w.exerciseId, seen)
    const recs = records.filter((r) => r.exerciseId === w.exerciseId)
    for (const [n, s] of w.sets.entries()) {
      const row: LiftSetRow = {
        setId: `new-${w.exerciseId}-${n}`, exerciseId: w.exerciseId, date: input.dateTime,
        start: startOf(w.exerciseId), receive: receiveOf(w.exerciseId, s.receive),
        reps: s.reps, madeReps: s.madeReps, weight: s.weight,
      }
      for (const pr of detectPrs(row, computeBests(seen, recs))) prs.push({ ...pr, exerciseId: w.exerciseId })
      seen.push(row)
      stored.push(row)
    }
  }
  // One per lift / variant / reps: the heaviest, beating the best from before the session
  const best = new Map<string, PrResult & { exerciseId: string }>()
  for (const pr of prs) {
    const key = `${pr.exerciseId}#${pr.variant}#${pr.reps}`
    const had = best.get(key)
    best.set(key, had ? { ...pr, previous: had.previous } : pr)
  }
  return {
    sessionId: session.id,
    prs: [...best.values()],
    maxCandidates: maxCandidates(stored, latestMaxes(entries), lifts),
  }
}
