/**
 * Warm-ups for weightlifting: pure, testable in Node.
 *
 * The structure follows Catalyst Athletics (Greg Everett): a few minutes of
 * general warm-up, joint and mobility work (wrists, elbows, ankles, hips,
 * upper back, shoulders), then barbell drills for the day's lifts with an
 * empty bar, then ramp sets up to the first work set. The snatch drills are
 * the Burgener warm-up (down and up, elbows high and outside, muscle snatch,
 * snatch land, snatch drop, hang power snatch), plus overhead squats.
 * Sources: backend/WEIGHTLIFTING.md.
 */
import type { MessageKey } from '../i18n'
import type { LiftFamily, LiftMeta } from './weightlifting'

/**
 * One thing to do in the warm-up. Generated items carry dictionary keys, so
 * they follow the app's language; the athlete's own items carry plain text.
 */
export interface WarmupItem {
  id: string
  group: 'general' | 'snatch' | 'clean' | 'jerk' | 'strength' | 'custom'
  label?: MessageKey
  text?: string
  amount?: { key: MessageKey; params?: Record<string, number> }
  amountText?: string
}

const reps = (n: number) => ({ key: 'wu.reps' as MessageKey, params: { n } })
const sets = (s: number, n: number) => ({ key: 'wu.sets' as MessageKey, params: { s, n } })
const eachSide = (n: number) => ({ key: 'wu.eachSide' as MessageKey, params: { n } })
const seconds = (n: number) => ({ key: 'wu.seconds' as MessageKey, params: { n } })
const minutes = (a: number, b: number) => ({ key: 'wu.minutes' as MessageKey, params: { a, b } })

const GENERAL: WarmupItem[] = [
  { id: 'g.cardio', group: 'general', label: 'wu.g.cardio', amount: minutes(3, 5) },
  { id: 'g.joints', group: 'general', label: 'wu.g.joints', amount: reps(10) },
  { id: 'g.ankles', group: 'general', label: 'wu.g.ankles', amount: eachSide(10) },
  { id: 'g.hips', group: 'general', label: 'wu.g.hips', amount: seconds(45) },
  { id: 'g.cossack', group: 'general', label: 'wu.g.cossack', amount: eachSide(5) },
  { id: 'g.tspine', group: 'general', label: 'wu.g.tspine', amount: reps(10) },
  { id: 'g.shoulders', group: 'general', label: 'wu.g.shoulders', amount: reps(15) },
]

const DRILLS: Record<Exclude<LiftFamily, 'clean_and_jerk'>, WarmupItem[]> = {
  // The Burgener warm-up, always in this order, then overhead squats
  snatch: [
    { id: 's.downUp', group: 'snatch', label: 'wu.s.downUp', amount: reps(5) },
    { id: 's.elbows', group: 'snatch', label: 'wu.s.elbows', amount: reps(5) },
    { id: 's.muscle', group: 'snatch', label: 'wu.s.muscle', amount: reps(5) },
    { id: 's.land', group: 'snatch', label: 'wu.s.land', amount: reps(5) },
    { id: 's.drop', group: 'snatch', label: 'wu.s.drop', amount: reps(5) },
    { id: 's.hangPower', group: 'snatch', label: 'wu.s.hangPower', amount: reps(3) },
    { id: 's.ohs', group: 'snatch', label: 'wu.s.ohs', amount: reps(5) },
  ],
  clean: [
    { id: 'c.frontSquat', group: 'clean', label: 'wu.c.frontSquat', amount: reps(5) },
    { id: 'c.muscle', group: 'clean', label: 'wu.c.muscle', amount: reps(5) },
    { id: 'c.tall', group: 'clean', label: 'wu.c.tall', amount: reps(3) },
    { id: 'c.hangPower', group: 'clean', label: 'wu.c.hangPower', amount: reps(3) },
  ],
  jerk: [
    { id: 'j.footwork', group: 'jerk', label: 'wu.j.footwork', amount: sets(2, 5) },
    { id: 'j.dip', group: 'jerk', label: 'wu.j.dip', amount: reps(5) },
    { id: 'j.pushPress', group: 'jerk', label: 'wu.j.pushPress', amount: reps(5) },
    { id: 'j.balance', group: 'jerk', label: 'wu.j.balance', amount: reps(3) },
  ],
  strength: [
    { id: 'st.squats', group: 'strength', label: 'wu.st.squats', amount: reps(10) },
    { id: 'st.barSquats', group: 'strength', label: 'wu.st.barSquats', amount: reps(8) },
    { id: 'st.rdl', group: 'strength', label: 'wu.st.rdl', amount: reps(8) },
  ],
}

/**
 * The warm-up for today's lifts: the general part, then the drills of every
 * family in the session (a clean & jerk brings both the clean and the jerk
 * drills), in the order the lifts come.
 */
export function autoWarmup(lifts: { liftMeta?: LiftMeta | null }[]): WarmupItem[] {
  const families: Exclude<LiftFamily, 'clean_and_jerk'>[] = []
  const want = (f: Exclude<LiftFamily, 'clean_and_jerk'>) => {
    if (!families.includes(f)) families.push(f)
  }
  for (const l of lifts) {
    const f = l.liftMeta?.family
    if (!f) continue
    if (f === 'clean_and_jerk') {
      want('clean')
      want('jerk')
    } else want(f)
  }
  return [...GENERAL, ...families.flatMap((f) => DRILLS[f])]
}
