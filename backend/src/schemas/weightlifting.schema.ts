/** Request shapes for the weightlifting endpoints. */

import { z, id, kg } from '../lib/validate'
import { EXPERIENCES, FEELS, LIFT_BASES, MAX_SOURCES, MISS_REASONS, RECEIVES, STARTS } from '../services/weightlifting.service'

/** One hand-entered best. A null weight removes it. */
const recordInput = z.object({
  exerciseId: id,
  start: z.enum(STARTS).nullish(),
  receive: z.enum(RECEIVES).nullish(),
  reps: z.number().int().min(1).max(10).optional(),
  weight: kg.nullable(),
  /** The day it was lifted, YYYY-MM-DD. Optional: most people don't remember. */
  achievedAt: z.iso.date().nullish(),
})

/** The setup screen: experience plus the bests the athlete knows. */
export const saveWeightliftingProfileSchema = z.object({
  experience: z.enum(EXPERIENCES),
  records: z.array(recordInput).max(40),
})

/** The athlete's list: hide a catalogue lift, add another exercise, or back to default */
export const liftListSchema = z.object({
  state: z.enum(['hidden', 'added', 'default']),
})

/** A lift's cue: a short reminder, or empty to remove it */
export const cueSchema = z.object({
  cue: z.string().max(120),
})

/** One set of a row as the athlete marked it */
const setMark = z.object({
  made: z.number().int().min(0).max(20),
  receive: z.enum(RECEIVES).nullish(),
  miss: z.enum(MISS_REASONS).nullish(),
  /** Complexes: which part was missed */
  missPart: z.number().int().min(0).max(3).nullish(),
})

/** One row of a logged session: weight × reps × sets, and each set's marks */
const logRow = z.object({
  weight: z.number().min(0.5).max(500),
  reps: z.number().int().min(1).max(20),
  sets: z.number().int().min(1).max(20),
  /** Older apps: reps made in total, and one receive for the row */
  made: z.number().int().min(0).max(400).optional(),
  receive: z.enum(RECEIVES).nullish(),
  marks: z.array(setMark).max(20).optional(),
})

/** A log card: a lift, or a complex of 2–4 lifts done as one set */
const logEntry = z.object({
  exerciseId: id.optional(),
  complex: z.object({
    parts: z.array(z.object({ exerciseId: id, reps: z.number().int().min(1).max(5) })).min(2).max(4),
  }).optional(),
  feel: z.enum(FEELS).nullish(),
  maxKg: z.number().min(1).max(500).nullish(),
  note: z.string().max(500).nullish(),
  rows: z.array(logRow).min(1).max(40),
}).refine((e) => Boolean(e.exerciseId) !== Boolean(e.complex), { message: 'Each entry is either a lift or a complex.' })

/** A weightlifting session logged after training */
export const logSessionSchema = z.object({
  dateTime: z.iso.datetime({ offset: true }),
  rpe: z.number().min(1).max(10).nullish(),
  bodyweight: z.number().min(20).max(300).nullish(),
  note: z.string().max(1000).nullish(),
  lifts: z.array(logEntry).min(1).max(20),
})

/** A max: for a base (dated, history kept), or a lift's own 1-rep max */
export const addMaxSchema = z.object({
  base: z.enum(LIFT_BASES).optional(),
  exerciseId: id.optional(),
  weight: kg,
  /** YYYY-MM-DD; today when left out */
  date: z.iso.date().nullish(),
  source: z.enum(MAX_SOURCES).default('tested'),
}).refine((m) => Boolean(m.base) !== Boolean(m.exerciseId), { message: 'Give a base or a lift, not both.' })
