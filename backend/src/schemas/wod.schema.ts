/**
 * Request shapes for the WOD endpoints. A result feeds the fatigue model
 * (as SetWOD rows), so the bounds keep impossible values out of history.
 * What a format requires (an AMRAP's cap, a score's time) is checked by
 * checkSpec / checkScore in services/wod.service.ts.
 */

import { z, id, kg, reps, count, seconds, notes, shortText } from '../lib/validate'
import { BOARD_MIME, WOD_FEELS, WOD_FORMATS, WOD_MODES, WOD_SOURCES } from '../services/wod.service'

const movement = z.object({
  exerciseId: id.nullish(),
  name: shortText,
  reps: reps.nullish(),
  weightKg: kg.nullish(),
  /** Metres: a WOD writes 400 m, not 0.4 km */
  distanceM: z.number().min(0).max(100_000).nullish(),
  calories: count.nullish(),
  seconds: seconds.nullish(),
  note: z.string().trim().max(200).nullish(),
})

/** Up to four hours: past that it isn't one workout */
const wodSeconds = z.number().int().min(1).max(4 * 3600)

export const wodSpecSchema = z.object({
  format: z.enum(WOD_FORMATS),
  capSec: wodSeconds.nullish(),
  rounds: z.number().int().min(1).max(200).nullish(),
  scheme: z.array(z.number().int().min(1).max(1000)).max(30).nullish(),
  intervalSec: z.number().int().min(10).max(1800).nullish(),
  workSec: z.number().int().min(5).max(1800).nullish(),
  restSec: z.number().int().min(0).max(1800).nullish(),
  alternate: z.boolean().nullish(),
  movements: z.array(movement).min(1).max(30),
})

export const saveWodSchema = z.object({
  name: shortText,
  spec: wodSpecSchema,
  source: z.enum(WOD_SOURCES).optional(),
})

export const logResultSchema = z.object({
  /** One of these when it's a saved WOD or a benchmark, so repeats compare */
  wodId: id.nullish(),
  benchmark: z.string().trim().max(40).nullish(),
  name: shortText,
  spec: wodSpecSchema,
  mode: z.enum(WOD_MODES),
  /** When it started; past dates allowed (logged after) */
  dateTime: z.iso.datetime({ offset: true }),
  /** How long it took, whatever the score */
  durationSec: wodSeconds,
  timeSec: wodSeconds.nullish(),
  rounds: z.number().int().min(0).max(1000).nullish(),
  reps: reps.nullish(),
  finished: z.boolean().optional(),
  scaled: z.boolean().optional(),
  feel: z.enum(WOD_FEELS).nullish(),
  notes: notes.nullish(),
  /** Also keep it in "My WODs" (a new WOD, not a benchmark or saved one) */
  save: z.boolean().optional(),
  /** Where that saved WOD came from */
  source: z.enum(WOD_SOURCES).optional(),
})

/**
 * A board photo: base64 JPEG/PNG. The app sends it resized to ~1600 px
 * (~300 KB); 6 MB of base64 (~4.5 MB of image) is the ceiling.
 */
export const scanSchema = z.object({
  image: z.string().min(1000).max(6_000_000).regex(/^[A-Za-z0-9+/=\s]+$/, 'not base64'),
  mime: z.enum(BOARD_MIME).optional(),
})

export const resultsQuerySchema = z.object({
  wodId: id.optional(),
  benchmark: z.string().trim().max(40).optional(),
})
