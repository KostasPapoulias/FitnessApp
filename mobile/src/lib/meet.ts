/**
 * A mock meet: three snatch and three clean & jerk attempts, competition
 * rules and clock. Pure, testable in Node.
 *
 * Rules (IWF competition guidance, backend/WEIGHTLIFTING.md):
 * - 1 minute to start an attempt; 2 minutes when following yourself.
 * - The next weight is declared within the first 30 seconds.
 * - After a good lift the bar goes up at least 1 kg; after a no-lift it may
 *   stay the same.
 * Attempt planning (coaching guides): opener ≈ 90–92% of the planned third,
 * second ≈ 95–97%, third at or just above the max.
 */

export type MeetLift = 'snatch' | 'cj'
export type Result = 'good' | 'noLift'

export interface Attempt {
  lift: MeetLift
  /** 1, 2 or 3 */
  n: number
  weight: number
  result: Result | null
}

/** Three attempts from a planned third: ~91%, ~96%, 100% of it, whole kilos, rising */
export function planAttempts(third: number): [number, number, number] {
  const t = Math.round(third)
  const first = Math.round(t * 0.91)
  const second = Math.max(first + 1, Math.round(t * 0.96))
  return [first, second, Math.max(second + 1, t)]
}

/** The planned third: the max ("safe") or the max + 1 kg ("pr") */
export const plannedThird = (max: number, aim: 'safe' | 'pr') => Math.round(max) + (aim === 'pr' ? 1 : 0)

/** The six attempts of a meet, planned */
export function meetAttempts(snatchThird: number, cjThird: number): Attempt[] {
  return [
    ...planAttempts(snatchThird).map((weight, i) => ({ lift: 'snatch' as const, n: i + 1, weight, result: null })),
    ...planAttempts(cjThird).map((weight, i) => ({ lift: 'cj' as const, n: i + 1, weight, result: null })),
  ]
}

/** The lightest the attempt at `index` may be, given the attempt before it on the same lift */
export function minimumWeight(attempts: Attempt[], index: number): number {
  const a = attempts[index]
  if (!a || a.n === 1) return 1
  const prev = attempts[index - 1]
  if (!prev?.result) return prev?.weight ?? 1
  return prev.result === 'good' ? prev.weight + 1 : prev.weight
}

/** Seconds on the clock: 1 minute for a lift's first attempt, 2 when following yourself */
export const clockSeconds = (attempt: Attempt) => (attempt.n === 1 ? 60 : 120)

/**
 * Record a result and keep the plan legal: every later attempt on the same
 * lift is raised to its new minimum if it fell below it.
 */
export function recordResult(attempts: Attempt[], index: number, result: Result): Attempt[] {
  const next = attempts.map((a, i) => (i === index ? { ...a, result } : a))
  for (let i = index + 1; i < next.length && next[i].lift === next[index].lift; i++) {
    const min = minimumWeight(next, i)
    if (next[i].weight < min) next[i] = { ...next[i], weight: min }
  }
  return next
}

export interface MeetResult {
  snatch: number | null
  cj: number | null
  /** null when either lift has no good attempt (a bomb-out) */
  total: number | null
  made: number
}

export function meetResult(attempts: Attempt[]): MeetResult {
  const best = (lift: MeetLift) => {
    const good = attempts.filter((a) => a.lift === lift && a.result === 'good').map((a) => a.weight)
    return good.length ? Math.max(...good) : null
  }
  const snatch = best('snatch')
  const cj = best('cj')
  return {
    snatch,
    cj,
    total: snatch != null && cj != null ? snatch + cj : null,
    made: attempts.filter((a) => a.result === 'good').length,
  }
}
