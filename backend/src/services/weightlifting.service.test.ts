import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  Best, checkLiftOptions, comfortZone, computeBests, detectPrs, fillMaxes, isClassicVariant, knownMaxes,
  estimatedDurationSeconds, expandComplexRow, expandRow, latestMaxes, LiftInfo, LiftSetRow, maxCandidates, MaxEntry,
  maxProgression, missSummary, restForPercent, setClaims, variantKey,
} from './weightlifting.service'
import { logToWrites } from './weightlifting-records.service'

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

describe('insights', () => {
  const r = (over: Partial<LiftSetRow> & { missReason?: string | null }) => ({
    ...row({}), missReason: null, ...over,
  })

  test('comfort zone: measured against the max at the time', () => {
    const rows = [
      // max 80 from the record: 72 is 90%
      r({ setId: 'a', weight: 72, reps: 1, madeReps: 1, date: day(2) }),
      r({ setId: 'b', weight: 72, reps: 1, madeReps: 1, date: day(2) }),
      r({ setId: 'c', weight: 72, reps: 1, madeReps: 1, date: day(2) }),
      r({ setId: 'd', weight: 78, reps: 1, madeReps: 0, date: day(3) }),
      r({ setId: 'e', weight: 78, reps: 1, madeReps: 0, date: day(3) }),
      r({ setId: 'f', weight: 78, reps: 1, madeReps: 1, date: day(3) }),
    ]
    const z = comfortZone('snatch', 'snatch', rows, [{ weight: 80, reps: 1, variant: 'floor|squat', achievedAt: null }])
    const b90 = z.bands.find((b) => b.from === 90)!
    assert.deepEqual([b90.attempts, b90.made], [3, 3])
    const b95 = z.bands.find((b) => b.from === 95)!
    assert.deepEqual([b95.attempts, b95.made], [3, 1])
    assert.equal(z.comfortFrom, 90)
  })

  test('no max known: nothing to measure against', () => {
    const z = comfortZone('snatch', 'snatch', [r({ weight: 60, madeReps: 0 })], [])
    // The first set has no max before it; its miss sets none either
    assert.equal(z.bands.reduce((n, b) => n + b.attempts, 0), 0)
    assert.equal(z.comfortFrom, null)
  })

  test('misses by reason and lift; hesitating at a weight made before', () => {
    const s = missSummary([
      r({ exerciseId: 'snatch', weight: 75, madeReps: 1, date: day(1) }),
      r({ exerciseId: 'snatch', weight: 75, madeReps: 0, missReason: 'hesitated', date: day(2) }),
      r({ exerciseId: 'snatch', weight: 80, madeReps: 0, missReason: 'hesitated', date: day(3) }),
      r({ exerciseId: 'clean', weight: 100, reps: 2, madeReps: 1, missReason: null, date: day(3) }),
    ])
    assert.equal(s.missedReps, 3)
    assert.deepEqual(s.byReason, { hesitated: 2, unmarked: 1 })
    assert.deepEqual(s.byLift, [{ exerciseId: 'snatch', missed: 2 }, { exerciseId: 'clean', missed: 1 }])
    assert.equal(s.hesitatedAtKnownWeight, 1)
  })
})

describe('logging after the fact', () => {
  test('a row becomes its sets, misses at the end', () => {
    assert.deepEqual(expandRow({ weight: 70, reps: 2, sets: 3, made: 5, receive: 'power' }).map((s) => s.madeReps), [2, 2, 1])
    assert.deepEqual(expandRow({ weight: 80, reps: 1, sets: 3, made: 1, receive: null }).map((s) => s.madeReps), [1, 0, 0])
    assert.deepEqual(expandRow({ weight: 60, reps: 3, sets: 2, made: 99, receive: null }).map((s) => s.madeReps), [3, 3])
    assert.equal(expandRow({ weight: 60, reps: 3, sets: 2, made: 6, receive: 'squat' })[0].receive, 'squat')
  })

  test('an estimated length, never asked', () => {
    assert.equal(estimatedDurationSeconds(12), 30 * 60)
    assert.equal(estimatedDurationSeconds(1), 10 * 60)
    assert.equal(estimatedDurationSeconds(500), 180 * 60)
  })
})

describe('the lifting log', () => {
  test('per-set marks: each set its own made reps, receive and miss reason', () => {
    const sets = expandRow({
      weight: 75, reps: 1, sets: 3,
      marks: [{ made: 1 }, { made: 1, receive: 'power' }, { made: 0, miss: 'forward' }],
    })
    assert.deepEqual(sets.map((s) => s.madeReps), [1, 1, 0])
    assert.deepEqual(sets.map((s) => s.receive), [null, 'power', null])
    assert.deepEqual(sets.map((s) => s.missReason), [null, null, 'forward'])
    // A reason on a made set is dropped; missing marks mean made
    const two = expandRow({ weight: 60, reps: 2, sets: 2, marks: [{ made: 2, miss: 'behind' }] })
    assert.deepEqual(two.map((s) => [s.madeReps, s.missReason]), [[2, null], [2, null]])
  })

  test('a complex: parts after the miss are not attempted', () => {
    const parts = [{ reps: 1 }, { reps: 1 }, { reps: 1 }]
    const out = expandComplexRow({
      weight: 90, reps: 1, sets: 2,
      marks: [{ made: 1 }, { made: 0, miss: 'press_out', missPart: 2 }],
    }, parts)
    // Clean and front squat both sets; the jerk made once, missed once
    assert.deepEqual(out.map((p) => p.map((s) => s.madeReps)), [[1, 1], [1, 1], [1, 0]])
    assert.equal(out[2][1].missReason, 'press_out')
    // Missed on the clean: the front squat and jerk weren't tried
    const early = expandComplexRow({ weight: 95, reps: 1, sets: 1, marks: [{ made: 0, missPart: 0 }] }, parts)
    assert.deepEqual(early.map((p) => p.length), [1, 0, 0])
    // 2 cleans + 1 jerk: part reps scale
    const reps = expandComplexRow({ weight: 80, reps: 1, sets: 1 }, [{ reps: 2 }, { reps: 1 }])
    assert.deepEqual(reps.map((p) => p[0].reps), [2, 1])
  })

  test('a complex card is stored as one exercise per part, sharing an id', () => {
    const writes = logToWrites([
      { exerciseId: 'snatch', feel: 'hard', maxKg: 90, rows: [{ weight: 70, reps: 1, sets: 2 }] },
      { complex: { parts: [{ exerciseId: 'clean', reps: 1 }, { exerciseId: 'jerk', reps: 1 }] }, feel: 'solid', rows: [{ weight: 90, reps: 1, sets: 3 }] },
    ], () => 'c1')
    assert.deepEqual(writes.map((w) => [w.exerciseId, w.sets.length, w.feel, w.complex?.id ?? null]), [
      ['snatch', 2, 'hard', null], ['clean', 3, 'solid', 'c1'], ['jerk', 3, 'solid', 'c1'],
    ])
  })
})

describe('dated maxes', () => {
  const entry = (over: Partial<MaxEntry>): MaxEntry => ({
    id: 'm', base: 'SNATCH', weight: 85, date: day(1), source: 'tested', createdAt: day(1), ...over,
  })
  const lifts = new Map<string, LiftInfo>([
    ['snatch', { base: 'SNATCH', style: 'snatch', definesMax: true }],
    ['power-snatch', { base: 'SNATCH', style: 'snatch', definesMax: false }],
    ['cj', { base: 'CLEAN_AND_JERK', style: null, definesMax: true }],
  ])

  test('the newest entry is the max, even if lower (a re-test after a layoff)', () => {
    const m = latestMaxes([entry({ id: 'a', weight: 90, date: day(1) }), entry({ id: 'b', weight: 86, date: day(5) })])
    assert.equal(m.SNATCH!.weight, 86)
    assert.equal(m.SNATCH!.source, 'tested')
    assert.equal(m.SNATCH!.id, 'b')
  })

  test('history: entries when there are any, else each logged single that beat the last', () => {
    const singles = [
      row({ weight: 80, date: day(1) }), row({ weight: 78, date: day(2) }), row({ weight: 85, date: day(3) }),
      row({ weight: 88, date: day(4), receive: 'power' }), row({ exerciseId: 'power-snatch', weight: 99, date: day(4) }),
    ]
    assert.deepEqual(maxProgression('SNATCH', [], [], singles, lifts).map((p) => p.weight), [80, 85])
    assert.deepEqual(
      maxProgression('SNATCH', [entry({ weight: 85, date: day(3) }), entry({ weight: 80, date: day(1) })], [], singles, lifts).map((p) => p.weight),
      [80, 85],
    )
  })

  test('a new max is offered only past a max the athlete set', () => {
    const sets = [
      { exerciseId: 'snatch', weight: 92, madeReps: 1, start: 'floor', receive: 'squat' },
      { exerciseId: 'snatch', weight: 95, madeReps: 0, start: 'floor', receive: 'squat' },
      { exerciseId: 'snatch', weight: 94, madeReps: 1, start: 'floor', receive: 'power' },
      { exerciseId: 'cj', weight: 120, madeReps: 1, start: null, receive: null },
    ]
    const set = { SNATCH: { weight: 90, source: 'tested' as const, date: day(1) }, CLEAN: { weight: 118, source: 'tested' as const } }
    assert.deepEqual(maxCandidates(sets, set, lifts).map((c) => [c.base, c.weight, c.previous]), [['SNATCH', 92, 90], ['CLEAN', 120, 118]])
    assert.deepEqual(maxCandidates(sets, {}, lifts), [])
  })
})
