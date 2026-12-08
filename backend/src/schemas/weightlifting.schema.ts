/** Request shapes for the weightlifting endpoints. */

import { z, id, kg } from '../lib/validate'
import { EXPERIENCES, RECEIVES, STARTS } from '../services/weightlifting.service'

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
