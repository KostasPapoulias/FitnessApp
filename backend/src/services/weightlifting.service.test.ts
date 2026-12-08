import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  Best, checkLiftOptions, computeBests, detectPrs, fillMaxes, isClassicVariant, knownMaxes,
  LiftInfo, LiftSetRow, restForPercent, setClaims, variantKey,
} from './weightlifting.service'

const day = (n: number) => new Date(Date.UTC(2026, 11, n))
const row = (over: Partial<LiftSetRow>): LiftSetRow => ({
  setId: 's', exerciseId: 'snatch', start: 'floor', receive: 'squat',
  reps: 1, madeReps: 1, weight: 80, date: day(1), ...over,
})

describe('lift options', () => {
  test('options must belong to the lift', () => {
    assert.equal(checkLiftOptions('snatch', 'hang_knee', 'power'), null)
    assert.equal(checkLiftOptions('jerk', 'behind_neck', 'split'), null)
    assert.ok(checkLiftOptions('jerk', 'floor', 'split'))
    assert.ok(checkLiftOptions('snatch', 'floor', 'push'))
    // A lift without options rejects any
    assert.ok(checkLiftOptions(null, 'floor', null))
    assert.equal(checkLiftOptions(null, null, null), null)
  })

  test('variant keys and classic variants', () => {
    assert.equal(variantKey('floor', 'squat'), 'floor|squat')
    assert.equal(variantKey(null, null), '')
    assert.equal(isClassicVariant('snatch', 'floor', 'squat'), true)
    assert.equal(isClassicVariant('snatch', 'floor', 'split'), true)
    assert.equal(isClassicVariant('snatch', 'floor', 'power'), false)
    assert.equal(isClassicVariant('clean', 'hang_knee', 'squat'), false)
    assert.equal(isClassicVariant('jerk', 'front', 'power'), true)
    assert.equal(isClassicVariant('jerk', 'behind_neck', 'split'), false)
    assert.equal(isClassicVariant(null), true)
  })
})

describe('bests', () => {
  test('a made rep proves a single; a full set proves its rep count', () => {
    assert.deepEqual(setClaims(row({ reps: 3, madeReps: 3, weight: 70 })), [
      { reps: 1, weight: 70 }, { reps: 3, weight: 70 },
    ])
    assert.deepEqual(setClaims(row({ reps: 3, madeReps: 2, weight: 70 })), [{ reps: 1, weight: 70 }])
    assert.deepEqual(setClaims(row({ madeReps: 0 })), [])
  })

  test('bests per variant and reps, earliest wins a tie, records included', () => {
    const bests = computeBests(
      [
        row({ setId: 'a', weight: 80, date: day(2) }),
        row({ setId: 'b', weight: 80, date: day(5) }), // equal, later: not a new best
        row({ setId: 'c', weight: 70, reps: 2, madeReps: 2, date: day(3) }),
        row({ setId: 'd', weight: 75, receive: 'power', date: day(4) }),
        row({ setId: 'e', weight: 90, madeReps: 0, date: day(6) }), // missed
      ],
      [{ exerciseId: 'snatch', variant: 'floor|squat', reps: 1, weight: 78, achievedAt: day(1) }],
    )
    const single = bests.find((b) => b.variant === 'floor|squat' && b.reps === 1)!
    assert.equal(single.weight, 80)
    assert.equal(single.setId, 'a')
    assert.equal(bests.find((b) => b.reps === 2)!.weight, 70)
    assert.equal(bests.find((b) => b.variant === 'floor|power')!.weight, 75)
    assert.equal(bests.length, 3)
  })

  test('a record beats lighter logged sets', () => {
    const bests = computeBests([row({ weight: 80 })], [
      { exerciseId: 'snatch', variant: 'floor|squat', reps: 1, weight: 85, achievedAt: null },
    ])
    assert.equal(bests[0].weight, 85)
    assert.equal(bests[0].source, 'record')
  })
})

describe('PR detection', () => {
  const others: Best[] = [
    { exerciseId: 'snatch', variant: 'floor|squat', reps: 1, weight: 80, date: day(1), source: 'logged' },
  ]

  test('heavier is a PR, equal is not', () => {
    assert.deepEqual(detectPrs(row({ weight: 81 }), others), [
      { reps: 1, weight: 81, variant: 'floor|squat', previous: 80 },
    ])
    assert.deepEqual(detectPrs(row({ weight: 80 }), others), [])
  })

  test('a first record has no previous; a miss is never a PR', () => {
    assert.deepEqual(detectPrs(row({ weight: 60, receive: 'power' }), others), [
      { reps: 1, weight: 60, variant: 'floor|power', previous: null },
    ])
    assert.deepEqual(detectPrs(row({ weight: 100, madeReps: 0 }), others), [])
  })

  test('a heavy double can be both a 1RM and a 2RM PR', () => {
    const prs = detectPrs(row({ weight: 82, reps: 2, madeReps: 2 }), others)
    assert.deepEqual(prs.map((p) => [p.reps, p.previous]), [[1, 80], [2, null]])
  })
})

describe('maxes', () => {
  const lifts = new Map<string, LiftInfo>([
    ['snatch', { base: 'SNATCH', style: 'snatch', definesMax: true }],
    ['powerSnatch', { base: 'SNATCH', style: 'snatch', definesMax: false }],
    ['cj', { base: 'CLEAN_AND_JERK', style: null, definesMax: true }],
    ['pull', { base: 'CLEAN', style: null, definesMax: false }],
    ['deadlift', { base: 'DEADLIFT', style: null, definesMax: true }],
  ])
  const best = (exerciseId: string, weight: number, variant = ''): Best =>
    ({ exerciseId, variant, reps: 1, weight, date: day(1), source: 'logged' })

  test('only classic singles of the lift itself set a max; a C&J proves clean and jerk', () => {
    const m = knownMaxes([
      best('snatch', 80, 'floor|squat'),
      best('snatch', 85, 'floor|power'), // power snatch: not the snatch max
      best('pull', 140), // a pull is not a clean
      best('powerSnatch', 90, 'floor|power'), // nor a power snatch a snatch
      best('cj', 100),
      best('deadlift', 180),
    ], lifts)
    assert.equal(m.SNATCH?.weight, 80)
    assert.equal(m.CLEAN_AND_JERK?.weight, 100)
    assert.equal(m.CLEAN?.weight, 100)
    assert.equal(m.JERK?.weight, 100)
    assert.equal(m.DEADLIFT?.weight, 180)
  })

  test('rep-based estimates fill squats and the deadlift when no single is known', () => {
    const m = knownMaxes([], lifts, { FRONT_SQUAT: 120.6, DEADLIFT: 171.2 })
    assert.equal(m.FRONT_SQUAT?.weight, 120)
    assert.equal(m.DEADLIFT?.weight, 171)
  })

  test('new start positions are accepted for snatch and clean, not the jerk', () => {
    assert.equal(checkLiftOptions('snatch', 'hip', 'squat'), null)
    assert.equal(checkLiftOptions('clean', 'tall', 'squat'), null)
    assert.ok(checkLiftOptions('jerk', 'tall', 'split'))
  })

  test('from a front squat alone, experience decides the clean (120 FS → 110 advanced)', () => {
    const fs = { FRONT_SQUAT: { weight: 120, source: 'record' as const } }
    const adv = fillMaxes(fs, 'advanced')
    assert.equal(adv.CLEAN?.weight, 110)
    assert.equal(adv.CLEAN?.source, 'estimate')
    assert.equal(adv.CLEAN?.from, 'FRONT_SQUAT')
    assert.equal(adv.CLEAN_AND_JERK?.weight, 106)
    assert.equal(adv.SNATCH?.weight, 84)
    const beginner = fillMaxes(fs, 'beginner')
    assert.equal(beginner.CLEAN?.weight, 81)
    assert.ok(beginner.SNATCH!.weight < adv.SNATCH!.weight)
  })

  test('known maxes are never overwritten; a back squat gives a front squat', () => {
    const m = fillMaxes({
      SNATCH: { weight: 70, source: 'record' },
      BACK_SQUAT: { weight: 150, source: 'record' },
    }, 'intermediate')
    assert.equal(m.SNATCH?.weight, 70)
    assert.equal(m.SNATCH?.source, 'record')
    assert.equal(m.FRONT_SQUAT?.weight, 127)
    // The snatch is a closer source for the C&J than the squat
    assert.equal(m.CLEAN_AND_JERK?.weight, 87)
    assert.equal(m.CLEAN_AND_JERK?.from, 'SNATCH')
  })

  test('nothing known: nothing estimated', () => {
    assert.deepEqual(fillMaxes({}, 'advanced'), {})
  })
})

test('rest by intensity', () => {
  assert.equal(restForPercent(90), 180)
  assert.equal(restForPercent(85), 180)
  assert.equal(restForPercent(80), 120)
  assert.equal(restForPercent(70), 90)
  assert.equal(restForPercent(null), 120)
})
