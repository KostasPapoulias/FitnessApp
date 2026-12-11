/**
 * Weightlifting helpers for the app: pure, no React Native, so they can be
 * unit-tested in Node. The server owns records, maxes and PRs (see
 * backend/src/services/weightlifting.service.ts); this file holds the types,
 * labels and the receive options the screens offer. Sessions are logged after
 * training (lib/liftLog.ts); nothing here prescribes weights.
 * Coaching sources: backend/WEIGHTLIFTING.md.
 */
import type { MessageKey } from '../i18n'

export type LiftBase =
  'SNATCH' | 'CLEAN' | 'JERK' | 'CLEAN_AND_JERK' | 'FRONT_SQUAT' | 'BACK_SQUAT' | 'DEADLIFT'
export type LiftStyle = 'snatch' | 'clean' | 'jerk'
export type Experience = 'beginner' | 'intermediate' | 'advanced'
export type Start =
  'floor' | 'hang_above_knee' | 'hang_knee' | 'hang_below_knee' | 'blocks' | 'hip' | 'tall' | 'front' | 'behind_neck'
export type Receive = 'squat' | 'power' | 'muscle' | 'split' | 'push'
export type LiftFamily = 'snatch' | 'clean' | 'jerk' | 'clean_and_jerk' | 'strength'
export type LiftRole = 'lift' | 'drill' | 'overhead' | 'pull' | 'press' | 'squat' | 'hinge' | 'cj'
export type MissReason = 'forward' | 'behind' | 'press_out' | 'hesitated' | 'early_arms' | 'footwork' | 'other'

/** What the server says about a lift (from the catalogue's LIFTS) */
export interface LiftMeta {
  family: LiftFamily
  role: LiftRole
  order: number
  start?: Start
  receive?: Receive
  /** A lifter's name for a linked row ("Back Squat" for "Barbell Full Squat") */
  name?: string
  /** This lift's best classic single is the max of its base */
  max?: boolean
}

/** A max, as the server reports it. Estimates are labelled as such in the UI. */
export interface Max {
  weight: number
  /** tested: entered on the Maxes screen; record: setup; logged: from sessions */
  source: 'tested' | 'record' | 'logged' | 'estimate'
  from?: LiftBase
  date?: string | null
  /** A dated max the athlete set, so it can be removed */
  id?: string
}

/** One point of a max's story (Maxes screen, "+2 since Sep") */
export interface MaxPoint {
  weight: number
  date: string | null
  source: Max['source']
  id?: string
}

export const LIFT_BASES: LiftBase[] = ['SNATCH', 'CLEAN', 'JERK', 'CLEAN_AND_JERK', 'FRONT_SQUAT', 'BACK_SQUAT', 'DEADLIFT']

/** A max's name as a title ("Snatch", "Front squat"), where BASE_LABEL is mid-sentence */
export const MAX_NAME: Record<LiftBase, MessageKey> = {
  SNATCH: 'wl.maxName.snatch',
  CLEAN: 'wl.maxName.clean',
  JERK: 'wl.maxName.jerk',
  CLEAN_AND_JERK: 'wl.maxName.cleanAndJerk',
  FRONT_SQUAT: 'wl.maxName.frontSquat',
  BACK_SQUAT: 'wl.maxName.backSquat',
  DEADLIFT: 'wl.maxName.deadlift',
}

/** Tested / Logged / Estimate, as the chips say */
export const maxSourceLabel = (source: Max['source']): MessageKey =>
  source === 'estimate' ? 'max.src.estimate' : source === 'logged' ? 'max.src.logged' : 'max.src.tested'

// ── how a lift felt ──────────────────────────────────────────────────────

export type Feel = 'easy' | 'good' | 'solid' | 'hard' | 'max'
export const FEELS: Feel[] = ['easy', 'good', 'solid', 'hard', 'max']
export const FEEL_LABEL: Record<Feel, MessageKey> = {
  easy: 'feel.easy',
  good: 'feel.good',
  solid: 'feel.solid',
  hard: 'feel.hard',
  max: 'feel.max',
}

// ── which max a lift's % is read against ─────────────────────────────────

/**
 * Where a lift's percentages come from. Same family only (the athlete's rule):
 * snatch variants, pulls and overhead work use the Snatch, clean variants the
 * Clean, jerks the Jerk, squats their squat. Presses and hinges (push press,
 * RDL, good morning) never borrow another lift's max: they use their own
 * best single, so 80% of a back squat can't become a good-morning weight.
 */
export type PctRef = { kind: 'base'; base: LiftBase } | { kind: 'own'; exerciseId: string }

export const pctRef = (exercise: { id: string; liftBase?: LiftBase | null; liftMeta?: LiftMeta | null }): PctRef => {
  const meta = exercise.liftMeta
  const base = exercise.liftBase
  if (!meta || !base) return { kind: 'own', exerciseId: exercise.id }
  if (meta.max) return { kind: 'base', base }
  if (meta.role === 'press' || meta.role === 'hinge') return { kind: 'own', exerciseId: exercise.id }
  return { kind: 'base', base }
}

/**
 * A complex's % options and default: the bases of its parts (a C&J when it
 * holds both a clean and a jerk), defaulting to the weakest, since the
 * weakest part limits the weight. Parts without a base add nothing.
 */
export const complexBases = (
  parts: { liftBase?: LiftBase | null; liftMeta?: LiftMeta | null; id: string }[],
  maxes: Partial<Record<LiftBase, Max>>,
): { options: LiftBase[]; weakest: LiftBase | null } => {
  const bases = [...new Set(parts.map(pctRef).flatMap((r) => (r.kind === 'base' ? [r.base] : [])))]
  if (bases.includes('CLEAN') && bases.includes('JERK')) bases.unshift('CLEAN_AND_JERK')
  const withMax = bases.filter((b) => maxes[b])
  const weakest = bases.includes('CLEAN_AND_JERK') && maxes.CLEAN_AND_JERK
    ? 'CLEAN_AND_JERK'
    : withMax.sort((a, b) => maxes[a]!.weight - maxes[b]!.weight)[0] ?? bases[0] ?? null
  return { options: bases, weakest }
}

/**
 * Round a weight worked out from a %: 2.5 kg plates, or 1 kg near the max
 * (≥ 90%), where small jumps matter.
 */
export const roundLoad = (kg: number, percent: number): number =>
  percent >= 90 ? Math.round(kg) : Math.round(kg / 2.5) * 2.5

export const FAMILIES: LiftFamily[] = ['snatch', 'clean', 'jerk', 'clean_and_jerk', 'strength']

export const FAMILY_LABEL: Record<LiftFamily, MessageKey> = {
  snatch: 'wl.family.snatch',
  clean: 'wl.family.clean',
  jerk: 'wl.family.jerk',
  clean_and_jerk: 'wl.family.cleanAndJerk',
  strength: 'wl.family.strength',
}

/** The max a lift counts toward ("Snatch", "Back squat"), for records and insights */
export const BASE_LABEL: Record<LiftBase, MessageKey> = {
  SNATCH: 'wl.base.snatch',
  CLEAN: 'wl.base.clean',
  JERK: 'wl.base.jerk',
  CLEAN_AND_JERK: 'wl.base.cleanAndJerk',
  FRONT_SQUAT: 'wl.base.frontSquat',
  BACK_SQUAT: 'wl.base.backSquat',
  DEADLIFT: 'wl.base.deadlift',
}

export const START_LABEL: Record<Start, MessageKey> = {
  floor: 'wl.start.floor',
  hang_above_knee: 'wl.start.hangAboveKnee',
  hang_knee: 'wl.start.hangKnee',
  hang_below_knee: 'wl.start.hangBelowKnee',
  blocks: 'wl.start.blocks',
  hip: 'wl.start.hip',
  tall: 'wl.start.tall',
  front: 'wl.start.front',
  behind_neck: 'wl.start.behindNeck',
}

export const RECEIVE_LABEL: Record<Receive, MessageKey> = {
  squat: 'wl.receive.squat',
  power: 'wl.receive.power',
  muscle: 'wl.receive.muscle',
  split: 'wl.receive.split',
  push: 'wl.receive.push',
}

export const MISS_REASONS: MissReason[] = ['forward', 'behind', 'press_out', 'hesitated', 'early_arms', 'footwork', 'other']
export const MISS_LABEL: Record<MissReason, MessageKey> = {
  forward: 'wl.miss.forward',
  behind: 'wl.miss.behind',
  press_out: 'wl.miss.pressOut',
  hesitated: 'wl.miss.hesitated',
  early_arms: 'wl.miss.earlyArms',
  footwork: 'wl.miss.footwork',
  other: 'wl.miss.other',
}

/** The name lifters use: "Back Squat", not the catalogue's "Barbell Full Squat" */
export const liftName = (exercise: { name: string; liftMeta?: LiftMeta | null }): string =>
  exercise.liftMeta?.name ?? exercise.name

/** The picker tab a lift sits in: an exercise you added (no catalogue entry) is strength work */
export const liftFamily = (exercise: { liftMeta?: LiftMeta | null }): LiftFamily =>
  exercise.liftMeta?.family ?? 'strength'

/**
 * Your lift list on top of the catalogue: a catalogue lift is in unless you
 * hid it; any other exercise is in only if you added it.
 */
export const inLiftList = (
  exercise: { id: string; liftMeta?: LiftMeta | null },
  list: { hidden: string[]; added: string[] } | undefined,
): boolean =>
  exercise.liftMeta ? !(list?.hidden ?? []).includes(exercise.id) : (list?.added ?? []).includes(exercise.id)

// ── receive options by experience ────────────────────────────────────────

/**
 * How a set may be logged as received. A beginner sees the ones that matter
 * (squat or power); an advanced lifter also split and muscle. The planned
 * receive is always offered.
 */
const RECEIVES: Record<Experience, Record<LiftStyle, Receive[]>> = {
  beginner: { snatch: ['squat', 'power'], clean: ['squat', 'power'], jerk: ['split', 'power', 'push'] },
  intermediate: { snatch: ['squat', 'power', 'muscle'], clean: ['squat', 'power', 'muscle'], jerk: ['split', 'power', 'push'] },
  advanced: {
    snatch: ['squat', 'power', 'split', 'muscle'],
    clean: ['squat', 'power', 'split', 'muscle'],
    jerk: ['split', 'power', 'push', 'squat'],
  },
}

export const receiveOptions = (style: LiftStyle, experience: Experience, planned: Receive | null): Receive[] => {
  const list = RECEIVES[experience][style]
  return planned && !list.includes(planned) ? [planned, ...list] : list
}

/** Same key format as the server's records: `${start}|${receive}`, '' without options. */
export const variantKey = (start?: string | null, receive?: string | null): string =>
  start || receive ? `${start ?? ''}|${receive ?? ''}` : ''
