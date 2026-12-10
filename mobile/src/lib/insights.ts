/**
 * The technique estimate: known maxes compared with coaching ratios. Pure,
 * testable in Node. Estimated maxes are never used: a ratio of two guesses
 * says nothing.
 *
 * Sources (backend/WEIGHTLIFTING.md): snatch ≈ 78–83% of the C&J (Takano,
 * Everett); front squat ≈ 105–110% of the C&J (Takano), so the C&J ≈ 91–95%
 * of the front squat; back squat ≈ 125–135% of the clean (Everett), so the
 * clean ≈ 74–80% of the back squat; front ≈ 85% of back squat; power
 * versions ≈ 85% of the full lift. These are rules of thumb: limb length,
 * bodyweight and level move them, so the app says "likely", never grades.
 */
import type { MessageKey } from '../i18n'
import type { Experience, LiftBase, Max } from './weightlifting'

export interface Ratio {
  id: string
  label: MessageKey
  /** value as a % (e.g. 80 = 80%) */
  value: number
  low: number
  high: number
  status: 'low' | 'ok' | 'high'
  /** What the status usually means */
  meaning: MessageKey
}

/** How far below the advanced range a squat-based ratio may sit and still be normal for the level */
const EXPERIENCE_SHIFT: Record<Experience, number> = { beginner: 12, intermediate: 6, advanced: 0 }

const known = (m: Max | null | undefined): number | null => (m && m.source !== 'estimate' ? m.weight : null)

/**
 * Every ratio that can be computed from known maxes. `power` holds the best
 * power snatch / power clean singles, when there are any.
 */
export function techniqueRatios(
  maxes: Partial<Record<LiftBase, Max>>,
  power: { snatch?: number | null; clean?: number | null },
  experience: Experience,
): Ratio[] {
  const shift = EXPERIENCE_SHIFT[experience]
  const out: Ratio[] = []
  const add = (
    id: string, label: MessageKey, a: number | null, b: number | null,
    low: number, high: number, lowMeaning: MessageKey, highMeaning: MessageKey,
  ) => {
    if (!a || !b) return
    const value = Math.round((a / b) * 100)
    const status = value < low ? 'low' : value > high ? 'high' : 'ok'
    out.push({
      id, label, value, low, high, status,
      meaning: status === 'low' ? lowMeaning : status === 'high' ? highMeaning : 'ins.ok',
    })
  }

  const sn = known(maxes.SNATCH)
  const cj = known(maxes.CLEAN_AND_JERK)
  const cl = known(maxes.CLEAN)
  const jk = known(maxes.JERK)
  const fs = known(maxes.FRONT_SQUAT)
  const bs = known(maxes.BACK_SQUAT)

  add('snatchCj', 'ins.snatchCj', sn, cj, 78, 83, 'ins.snatchCjLow', 'ins.snatchCjHigh')
  // Experience only lowers the bottom of these ranges: a beginner is expected
  // to sit lower, but one at the advanced ratio isn't strength-limited for it
  add('cjFront', 'ins.cjFront', cj, fs, 91 - shift, 95, 'ins.cjFrontLow', 'ins.cjFrontHigh')
  add('cleanBack', 'ins.cleanBack', cl, bs, 74 - shift, 80, 'ins.cleanBackLow', 'ins.cleanBackHigh')
  add('frontBack', 'ins.frontBack', fs, bs, 80, 90, 'ins.frontBackLow', 'ins.frontBackHigh')
  // The jerk shouldn't trail the clean: below ~95% the jerk caps the C&J
  add('jerkClean', 'ins.jerkClean', jk, cl, 95, 110, 'ins.jerkCleanLow', 'ins.jerkCleanHigh')
  add('powerSnatch', 'ins.powerSnatch', power.snatch ?? null, sn, 80, 90, 'ins.powerLow', 'ins.powerHigh')
  add('powerClean', 'ins.powerClean', power.clean ?? null, cl, 80, 90, 'ins.powerLow', 'ins.powerHigh')
  return out
}

/**
 * One line summing it up: technique-limited when the lifts sit low against
 * the squats, strength-limited when they sit high, balanced otherwise.
 */
export function techniqueVerdict(ratios: Ratio[]): MessageKey | null {
  const squat = ratios.filter((r) => r.id === 'cjFront' || r.id === 'cleanBack')
  if (squat.length === 0) return null
  if (squat.some((r) => r.status === 'low')) return 'ins.verdictTechnique'
  if (squat.some((r) => r.status === 'high')) return 'ins.verdictStrength'
  return 'ins.verdictBalanced'
}
