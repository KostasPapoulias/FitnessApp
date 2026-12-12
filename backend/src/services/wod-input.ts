import { wodSpecSchema } from '../schemas/wod.schema'
import { WodError } from './wod-records.service'
import type { WodSpec } from './wod.service'

/**
 * A WOD written loosely, as the AI writes it (the coach's propose_wod
 * arguments, the board reader's JSON), turned into a validated WodSpec.
 *
 * The loose shape uses the words a person would: minutes for the cap, a rep
 * scheme, men's / women's loads. Anything that doesn't fit the spec's
 * bounds (negative reps, a 10-hour cap) is a WodError, which the coach gets
 * back to correct, and the board reader drops.
 */

export interface LooseMovement {
  name?: unknown
  exerciseId?: unknown
  reps?: unknown
  weightKg?: unknown
  /** The women's load, when the board gives both ("43/29") */
  weightKgFemale?: unknown
  distanceM?: unknown
  calories?: unknown
  note?: unknown
}

export interface LooseWod {
  format?: unknown
  timeCapMinutes?: unknown
  rounds?: unknown
  repScheme?: unknown
  intervalSeconds?: unknown
  workSeconds?: unknown
  restSeconds?: unknown
  alternate?: unknown
  movements?: LooseMovement[] | unknown
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined)
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)

/** `female` picks the women's load where one is given */
export function specFromLoose(input: LooseWod, { female = false } = {}): WodSpec {
  const movements = Array.isArray(input.movements) ? (input.movements as LooseMovement[]) : []
  const raw = {
    format: typeof input.format === 'string' ? input.format.trim().toLowerCase() : input.format,
    capSec: num(input.timeCapMinutes) != null ? Math.round(num(input.timeCapMinutes)! * 60) : undefined,
    rounds: num(input.rounds),
    scheme: Array.isArray(input.repScheme) && input.repScheme.length ? input.repScheme : undefined,
    intervalSec: num(input.intervalSeconds),
    workSec: num(input.workSeconds),
    // 0 s rest is real (rest-free intervals), so not through num()
    restSec: typeof input.restSeconds === 'number' && input.restSeconds >= 0 ? input.restSeconds : undefined,
    alternate: typeof input.alternate === 'boolean' ? input.alternate : undefined,
    movements: movements.map((m) => ({
      exerciseId: text(m?.exerciseId) ?? null,
      name: (text(m?.name) ?? '').slice(0, 120),
      reps: num(m?.reps),
      weightKg: (female ? num(m?.weightKgFemale) : undefined) ?? num(m?.weightKg),
      distanceM: num(m?.distanceM),
      calories: num(m?.calories),
      note: text(m?.note)?.slice(0, 200),
    })),
  }
  const parsed = wodSpecSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new WodError(`${issue.path.join('.') || 'WOD'}: ${issue.message}`)
  }
  return parsed.data as WodSpec
}
