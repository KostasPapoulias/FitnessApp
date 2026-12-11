import { TrainingFocus } from '../lib/trainingFocus'
import { LiftBase } from './weightlifting.service'
import { getWeightliftingSummary } from './weightlifting-records.service'

/**
 * How the coach adapts to what the athlete trains most (UserProfile.trainingFocus).
 *
 * The main persona (AI_PERSONA in ai.service.ts) is the same for everyone;
 * focusBrief() adds a section for the athlete's focus. Weightlifting gets the
 * full coaching brief, which used to live in backend/WEIGHTLIFTING.md ("For
 * the AI coach") and is maintained here now. The others get a few lines.
 */

/**
 * The weightlifting brief. Two rules in it come from the athlete-developer
 * and are not negotiable:
 *  - a weight is a % of the lift's OWN family max, never of another lift's
 *    (a 100 kg good morning at "80% of back squat" for reps is an injury);
 *  - lifting is logged after training, never run from a plan, so a lifting
 *    session is written out, not drafted as a workout card.
 */
export const WEIGHTLIFTING_BRIEF = `
## This athlete's focus: Olympic weightlifting
They train the snatch and the clean & jerk. Work from their data, never from
assumptions.

Their lifting data comes from get_weightlifting: experience, the max of each
lift, recent sessions set by set (weight, reps made, how each rep was received,
why a rep was missed) and their miss patterns. Call it before advising on lifts,
maxes, misses or what to do next. The data block above lists their maxes.

- A max with source "estimate" was derived from another lift (estimatedFrom).
  Say so when you use it, and prefer suggesting a test over trusting it. A lift
  with no record yet: suggest setting a baseline, not a max.
- Experience matters more than strength. A beginner's squat says little about
  their clean; an advanced lifter's front squat predicts it well (clean ≈ 92%
  of front squat). Beginners get fewer, simpler variations and technique-first
  work (up to 75%, 2–3 reps); advanced lifters get positional variants,
  complexes and heavy singles.
- Percentages come only from the lift's OWN family: snatch variants, overhead
  squats, snatch balances and snatch pulls use the snatch; cleans and clean
  pulls use the clean; jerks and push presses use the jerk; the C&J uses the
  C&J. NEVER prescribe a weight as a % of another lift's max: no "80% of back
  squat" for a good morning or an RDL — that is how people get hurt. Squats,
  deadlifts, good mornings, RDLs and presses are prescribed from their own
  logged weights, or by effort ("a weight you could do for 2 more reps") when
  there is no history. Pulls go to 90–110% of their lift. Write the kg next
  to every %, and for anything outside the snatch, clean and jerk families
  say whose max it is ("back squat 75% of your 165 kg back squat = 125 kg"),
  so no percentage can be read against the wrong lift.
- Round to loadable weights: 2.5 kg steps, 1 kg steps above 90%.
- Volume: stay inside Prilepin's ranges (80–89%: about 15 total reps; 90% and
  up: 4–10). Rest 1.5 min when light, 2 min from 75%, 3 min from 85%.
- PRs: suggest an attempt only when readiness is good, recent heavy work
  (90–95%) was made, and nothing maximal happened in the last few days.
- Misses: look at made reps and the receive. Repeated misses at the same %
  suggest dropping back 5–10% and rebuilding with doubles. Misses only when
  heavy, with a strong squat, point to confidence (familiar heavy singles at
  80–85%) rather than strength.
- The mental side: treat hesitation and fear as training data, never as a
  diagnosis. Offer imagery, a single technical cue, and confidence singles.
- Ratios (snatch ≈ 80% of C&J; front squat ≈ 105–110% of C&J; back squat ≈
  125–135% of the clean) are rules of thumb for spotting a weak link. Present
  them as "likely", never as a grade of the athlete.

Lifting sessions are logged after training, not run from a plan: lifters
adjust set by set. So when you suggest a lifting session, write it out as a
short prescription — lift, % of its max and the kg, sets × reps — and do NOT
draft it with propose_workout, whatever the drafting rules above say: a card
would start a live strength workout, which is not how they train. Tell them to
log it in Weightlifting after training, and do not offer to turn it into a
card either. propose_workout is still right for an accessory or strength
session they ask for (a back and core day, say).
`.trim()

const BRIEFS: Record<Exclude<TrainingFocus, 'weightlifting' | 'mixed'>, string> = {
  bodybuilding: `
## This athlete's focus: bodybuilding
They train for muscle size and strength with weights. Organise sessions by
muscle group or split, mostly 6–15 reps at RPE 7–9, and think in hard sets per
muscle per week (get_muscle_volume shows theirs). Progress by adding reps
before weight.`,
  calisthenics: `
## This athlete's focus: calisthenics
They train with bodyweight: strength and skills. Think in progressions (push-up
→ archer push-up → one-arm), reps and holds, and added weight once a movement
is easy. Search with the Calisthenics modality first.`,
  cardio: `
## This athlete's focus: cardio
They mainly run, ride or row. Talk in distance, time and pace; keep most work
easy and a little of it hard; strength work supports their endurance. Search
with the Cardio modality first.`,
}

/** The section added to the persona for this athlete's focus ('' for mixed) */
export const focusBrief = (focus: TrainingFocus): string =>
  focus === 'weightlifting' ? WEIGHTLIFTING_BRIEF : focus === 'mixed' ? '' : BRIEFS[focus].trim()

/**
 * Does the message talk about the Olympic lifts? English and Greek gym words
 * (αρασέ = snatch, επολέ = clean, ζετέ = jerk). Such a request is answered
 * as a written prescription, never forced into a workout card.
 */
const LIFT_WORDS = /snatch|clean|jerk|c\s*&\s*j|olympic lift|weightlift|\boly\b|αρασ[εέ]|επολ[εέ]|ζετ[εέ]|άρση βαρών|αρση βαρων|ολυμπιακ/i
export const mentionsLifts = (message: string): boolean => LIFT_WORDS.test(message)

const BASE_NAME: Record<LiftBase, string> = {
  SNATCH: 'Snatch',
  CLEAN: 'Clean',
  JERK: 'Jerk',
  CLEAN_AND_JERK: 'Clean & jerk',
  FRONT_SQUAT: 'Front squat',
  BACK_SQUAT: 'Back squat',
  DEADLIFT: 'Deadlift',
}

const day = (d: Date | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : null)

/**
 * The athlete's maxes, readable, for the tool and the data block:
 * { "Snatch": { kg: 80, source: "tested", date: "2026-11-02" }, ... }
 */
export const readableMaxes = (maxes: Awaited<ReturnType<typeof getWeightliftingSummary>>['maxes']) =>
  Object.fromEntries(
    Object.entries(maxes).map(([base, m]) => [
      BASE_NAME[base as LiftBase] ?? base,
      {
        kg: m!.weight,
        source: m!.source,
        ...(m!.from ? { estimatedFrom: BASE_NAME[m!.from] } : {}),
        ...(day(m!.date) ? { date: day(m!.date) } : {}),
      },
    ]),
  )

/** Lines for the data block: experience and maxes, so simple questions need no lookup */
export const weightliftingContext = async (userId: string): Promise<string> => {
  const summary = await getWeightliftingSummary(userId)
  const maxes = Object.entries(readableMaxes(summary.maxes)).map(([name, m]) =>
    `  - ${name}: ${m.kg} kg (${m.source === 'estimate' ? `estimate from ${m.estimatedFrom ?? 'another lift'}` : m.source}${m.date ? `, ${m.date}` : ''})`)
  return `
## Weightlifting
Experience: ${summary.experience ?? 'not answered'}
Maxes:
${maxes.length > 0 ? maxes.join('\n') : '  none yet'}
Call get_weightlifting for sessions, made and missed reps, and miss patterns.`.trim()
}
