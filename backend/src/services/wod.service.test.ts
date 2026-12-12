import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BENCHMARKS } from './wod-benchmarks'
import {
  ALIAS_TARGETS, checkScore, checkSpec, compareScores, matchMovement, movementKey, normalizeSpec, plannedSeconds, roundReps,
  scoreWords, wodSetWrites, type WodSpec,
} from './wod.service'
import { WOD_MOVEMENT_NAMES } from './ai-tools.service'

const cindy: WodSpec = normalizeSpec({
  format: 'amrap', capSec: 1200,
  movements: [
    { exerciseId: 'pull', name: 'Pull-Up', reps: 5 },
    { exerciseId: 'push', name: 'Push-Up', reps: 10 },
    { exerciseId: 'squat', name: 'Air Squat', reps: 15 },
  ],
})

// Read from the file: prisma/ is outside the tests' rootDir. An exercise entry
// starts its line with name + modality (lift metadata has a name too, without one)
const CATALOGUE = new Set(
  [...readFileSync(join(__dirname, '../../prisma/exercise-catalogue.ts'), 'utf8').matchAll(/^\s*name: '([^']+)', modality:/gm)].map((m) => m[1]),
)

test('every alias and every name the coach is told to use is a catalogue exercise', () => {
  for (const name of [...ALIAS_TARGETS, ...WOD_MOVEMENT_NAMES]) assert.ok(CATALOGUE.has(name), `"${name}" is not in the catalogue`)
})

test('movement names match the way boxes write them', () => {
  const byKey = new Map([...CATALOGUE].map((n) => [movementKey(n), n]))
  const cases: [string, string | null][] = [
    ['Pull-ups', 'Pull-Up'], ['pull up', 'Pull-Up'], ['T2B', 'Toes-to-Bar'], ['c2b', 'Chest-to-Bar Pull-Up'],
    ['Air Bike', 'Assault Bike'], ['Echo bike', 'Assault Bike'], ['row', 'Rowing'], ['Wall balls', 'Wall Ball'],
    ['DUs', 'Double Under'], ['thrusters', 'Barbell Thruster'], ['HSPU', 'Handstand Push-Up'], ['Burpees', 'Burpee'],
    ['OHS', 'Barbell Overhead Squat'], ['squats', 'Air Squat'], ['Sandbag carry', null],
    ['C2B pull-ups', 'Chest-to-Bar Pull-Up'], ['Cal Bike', 'Assault Bike'], ['Calorie Row', 'Rowing'],
    ['Row (m)', 'Rowing'], ['T2B strict', 'Toes-to-Bar'], ['Yoke carry', null],
  ]
  for (const [written, expected] of cases) assert.equal(matchMovement(written, byKey), expected, written)
})

test('scores in words, for the coach', () => {
  assert.equal(scoreWords('fortime', { finished: true, timeSec: 245 }), '4:05')
  assert.equal(scoreWords('fortime', { finished: false, rounds: 2, reps: 5 }), 'capped at 2 rounds + 5 reps')
  assert.equal(scoreWords('amrap', { rounds: 17, reps: 2 }), '17 rounds + 2 reps')
  assert.equal(scoreWords('emom', { rounds: 10 }), '10 intervals')
})

test('every benchmark movement is a catalogue exercise', () => {
  const names = CATALOGUE
  assert.ok(names.size > 250, 'catalogue names not found')
  for (const b of BENCHMARKS) {
    for (const m of b.spec.movements) assert.ok(names.has(m.name), `${b.name}: "${m.name}" is not in the catalogue`)
    assert.equal(checkSpec(normalizeSpec(b.spec)), null, `${b.name} is incomplete`)
  }
})

test('benchmark keys are unique', () => {
  assert.equal(new Set(BENCHMARKS.map((b) => b.key)).size, BENCHMARKS.length)
})

test('normalize keeps only what the format uses, with defaults', () => {
  const emom = normalizeSpec({ format: 'emom', rounds: 10, capSec: 999, movements: cindy.movements })
  assert.equal(emom.intervalSec, 60)
  assert.equal(emom.capSec, undefined)
  const tabata = normalizeSpec({ format: 'intervals', movements: cindy.movements })
  assert.deepEqual([tabata.workSec, tabata.restSec, tabata.rounds], [20, 10, 8])
  const fran = normalizeSpec({ format: 'fortime', scheme: [21, 15, 9], movements: cindy.movements })
  assert.equal(fran.rounds, 3)
})

test('a spec needs what its format needs', () => {
  assert.match(checkSpec({ format: 'amrap', movements: cindy.movements }) ?? '', /time cap/)
  assert.match(checkSpec({ format: 'emom', movements: cindy.movements }) ?? '', /intervals/)
  assert.match(checkSpec({ format: 'fortime', movements: [] }) ?? '', /movement/)
  assert.equal(checkSpec(cindy), null)
})

test('a score needs what its format needs', () => {
  assert.match(checkScore('fortime', { finished: true }) ?? '', /time/)
  assert.equal(checkScore('fortime', { finished: true, timeSec: 300 }), null)
  assert.match(checkScore('fortime', { finished: false }) ?? '', /rounds/)
  assert.equal(checkScore('fortime', { finished: false, rounds: 2, reps: 10 }), null)
  assert.match(checkScore('amrap', {}) ?? '', /rounds/)
  assert.equal(checkScore('amrap', { rounds: 0, reps: 12 }), null)
})

test('for time: finishing beats the cap, then faster wins; capped, more work wins', () => {
  assert.ok(compareScores('fortime', { finished: true, timeSec: 600 }, { finished: false, rounds: 9 }) > 0)
  assert.ok(compareScores('fortime', { finished: true, timeSec: 290 }, { finished: true, timeSec: 300 }) > 0)
  assert.ok(compareScores('fortime', { finished: false, rounds: 2, reps: 5 }, { finished: false, rounds: 2, reps: 9 }) < 0)
})

test('AMRAP and the interval formats: more rounds, then more reps', () => {
  assert.ok(compareScores('amrap', { rounds: 18, reps: 3 }, { rounds: 17, reps: 29 }) > 0)
  assert.ok(compareScores('amrap', { rounds: 18, reps: 3 }, { rounds: 18, reps: 4 }) < 0)
  assert.equal(compareScores('emom', { rounds: 30 }, { rounds: 30 }), 0)
})

test('planned length by format', () => {
  assert.equal(plannedSeconds(cindy), 1200)
  assert.equal(plannedSeconds(normalizeSpec({ format: 'intervals', movements: cindy.movements })), 240)
  assert.equal(plannedSeconds(normalizeSpec({ format: 'emom', intervalSec: 120, rounds: 5, movements: cindy.movements })), 600)
})

test('AMRAP: 18 rounds + 12 reps becomes each movement’s real total', () => {
  const writes = wodSetWrites(cindy, { rounds: 18, reps: 12 }, 1200)
  assert.equal(writes.length, 3)
  // 12 of a 30-rep round = 0.4 of a round
  for (const w of writes) assert.equal(w.rounds, 18.4)
  assert.deepEqual(writes.map((w) => w.reps), [5, 10, 15])
  assert.ok(writes.every((w) => w.time === 1200))
})

test('Fran: the rep scheme gives 45 reps of each, finished or capped', () => {
  const fran = normalizeSpec({
    format: 'fortime', scheme: [21, 15, 9],
    movements: [{ exerciseId: 't', name: 'Thruster', weightKg: 43 }, { exerciseId: 'p', name: 'Pull-Up' }],
  })
  assert.equal(roundReps(fran, 0), 42)
  const done = wodSetWrites(fran, { finished: true, timeSec: 300 }, 300)
  for (const w of done) assert.equal(Math.round((w.reps ?? 0) * w.rounds), 45)
  assert.equal(done[0].weight, 43)
  // Capped after the 21s and 21 of the 30 reps in the 15s: 21 + 10.5 each
  const capped = wodSetWrites(fran, { finished: false, rounds: 1, reps: 21 }, 600)
  assert.equal(capped[0].rounds, 1.7)
  assert.equal(Math.round((capped[0].reps ?? 0) * capped[0].rounds), 32)
})

test('EMOM alternating: each movement only in its own intervals', () => {
  const emom = normalizeSpec({
    format: 'emom', rounds: 10, alternate: true,
    movements: [{ exerciseId: 'a', name: 'A', reps: 10 }, { exerciseId: 'b', name: 'B', reps: 20 }],
  })
  const w = wodSetWrites(emom, { rounds: 10 }, 600)
  // 5 intervals each: 50 of A, 100 of B
  assert.equal(Math.round((w[0].reps ?? 0) * w[0].rounds), 50)
  assert.equal(Math.round((w[1].reps ?? 0) * w[1].rounds), 100)
})

test('Death By: the ladder plus the failed interval’s reps', () => {
  const death = normalizeSpec({ format: 'deathby', movements: [{ exerciseId: 'b', name: 'Burpee' }] })
  // 12 intervals done = 1 + 2 + … + 12 = 78, and 7 more in the 13th
  const [w] = wodSetWrites(death, { rounds: 12, reps: 7 }, 780)
  // Stored as whole reps per round, so within a rep or so of 85
  assert.ok(Math.abs((w.reps ?? 0) * w.rounds - 85) <= w.rounds / 2)
})

test('text-only movements write no sets', () => {
  const spec = normalizeSpec({
    format: 'amrap', capSec: 600,
    movements: [{ exerciseId: 'a', name: 'Burpee', reps: 10 }, { name: 'Sandbag carry', distanceM: 50 }],
  })
  const writes = wodSetWrites(spec, { rounds: 5 }, 600)
  assert.equal(writes.length, 1)
  assert.equal(writes[0].exerciseId, 'a')
})
