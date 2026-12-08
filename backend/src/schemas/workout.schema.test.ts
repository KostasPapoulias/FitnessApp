/**
 * Tests that the request schemas keep rejecting out-of-range values — a
 * loosened bound fails silently until bad data is stored.
 */

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'

import { logSetSchema, updateSetSchema } from './workout.schema'
import { overrideFatigueSchema } from './fatigue.schema'
import { logNutritionSchema, logSleepSchema, updateProfileSchema } from './profile.schema'

const accepts = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) =>
  assert.ok(schema.safeParse(value).success, `should have accepted ${JSON.stringify(value)}`)

const rejects = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) =>
  assert.ok(!schema.safeParse(value).success, `should have rejected ${JSON.stringify(value)}`)

const strengthSet = {
  workoutExerciseId: 'we_123',
  setNumber: 1,
  setType: 'STRENGTH' as const,
  reps: 8,
  weight: 100,
  rpe: 8,
}

describe('logSetSchema', () => {
  test('weightlifting detail on a strength set', () => {
    accepts(logSetSchema, { ...strengthSet, lift: { madeReps: 2, start: 'hang_knee', receive: 'power' } })
    accepts(logSetSchema, { ...strengthSet, lift: { madeReps: 0 } })
    rejects(logSetSchema, { ...strengthSet, lift: { madeReps: -1 } })
    rejects(logSetSchema, { ...strengthSet, lift: { madeReps: 1, start: 'roof' } })
    rejects(logSetSchema, { ...strengthSet, lift: { madeReps: 1, receive: 'flying' } })
    rejects(logSetSchema, { ...strengthSet, lift: {} })
    accepts(logSetSchema, { ...strengthSet, lift: { madeReps: 0, receive: 'power', missReason: 'forward' } })
    rejects(logSetSchema, { ...strengthSet, lift: { madeReps: 0, missReason: 'bad luck' } })
  })

  test('accepts an ordinary strength set', () => {
    accepts(logSetSchema, strengthSet)
  })

  test('rejects a negative weight', () => {
    rejects(logSetSchema, { ...strengthSet, weight: -50 })
  })

  test('rejects a weight past anything ever lifted', () => {
    rejects(logSetSchema, { ...strengthSet, weight: 5000 })
  })

  test('rejects a ten-hour rest between sets', () => {
    rejects(logSetSchema, { ...strengthSet, restSeconds: 36_000 })
  })

  test('rejects an RPE outside 1..10', () => {
    rejects(logSetSchema, { ...strengthSet, rpe: 0 })
    rejects(logSetSchema, { ...strengthSet, rpe: 11 })
    rejects(logSetSchema, { ...strengthSet, rpe: -3 })
  })

  test('accepts an absent RPE — not recording effort is information', () => {
    accepts(logSetSchema, { ...strengthSet, rpe: undefined })
    accepts(logSetSchema, { ...strengthSet, rpe: null })
  })

  test('rejects fractional reps', () => {
    rejects(logSetSchema, { ...strengthSet, reps: 8.5 })
  })

  test('rejects an unknown modality', () => {
    rejects(logSetSchema, { ...strengthSet, setType: 'YOGA' })
  })

  test('rejects a missing or empty workoutExerciseId', () => {
    rejects(logSetSchema, { ...strengthSet, workoutExerciseId: '' })
    const { workoutExerciseId: _omitted, ...withoutId } = strengthSet
    rejects(logSetSchema, withoutId)
  })

  test('rejects setNumber 0 — sets are 1-indexed', () => {
    rejects(logSetSchema, { ...strengthSet, setNumber: 0 })
  })

  test('rejects a string where a number belongs', () => {
    // `'80' > 100` is false, which is how strings once passed a range check
    rejects(logSetSchema, { ...strengthSet, weight: '100' })
    rejects(logSetSchema, { ...strengthSet, rpe: '8' })
  })

  test('allows negative addedWeight on calisthenics — that is assistance', () => {
    const assisted = {
      workoutExerciseId: 'we_1',
      setNumber: 1,
      setType: 'CALISTHENICS' as const,
      reps: 6,
      addedWeight: -20,
    }
    accepts(logSetSchema, assisted)
    rejects(logSetSchema, { ...assisted, addedWeight: -900 })
  })

  test('distance is kilometres, so a client sending metres is rejected', () => {
    // Distance is km; a client sending metres must be rejected
    accepts(logSetSchema, {
      workoutExerciseId: 'we_1', setNumber: 1, setType: 'CARDIO', time: 1800, distance: 5,
    })
    rejects(logSetSchema, {
      workoutExerciseId: 'we_1', setNumber: 1, setType: 'CARDIO', time: 1800, distance: 5000,
    })
  })

  test('drops a field that does not belong to the modality', () => {
    const parsed = logSetSchema.safeParse({
      workoutExerciseId: 'we_1',
      setNumber: 1,
      setType: 'CARDIO',
      time: 1800,
      distance: 5,
      weight: 200,
    })
    assert.ok(parsed.success)
    assert.ok(!('weight' in parsed.data))
  })

  test('leaves a run track for validateRun rather than checking it twice', () => {
    accepts(logSetSchema, {
      workoutExerciseId: 'we_1',
      setNumber: 1,
      setType: 'CARDIO',
      time: 1800,
      run: { points: [{ lat: 1, lng: 2 }], anythingElse: true },
    })
  })

  test('rejects a run longer than a day on the clock', () => {
    rejects(logSetSchema, {
      workoutExerciseId: 'we_1',
      setNumber: 1,
      setType: 'CARDIO',
      time: 90_000,
    })
  })
})

describe('updateSetSchema', () => {
  test('distinguishes absent from null — leave alone vs clear', () => {
    const untouched = updateSetSchema.safeParse({ reps: 10 })
    assert.ok(untouched.success)
    assert.equal(untouched.data.rpe, undefined)

    const cleared = updateSetSchema.safeParse({ reps: 10, rpe: null })
    assert.ok(cleared.success)
    assert.equal(cleared.data.rpe, null)
  })

  test('rejects out of range rather than clamping it', () => {
    // Out of range is rejected, never silently clamped
    rejects(updateSetSchema, { weight: 10_000 })
    rejects(updateSetSchema, { rpe: 99 })
  })

  test('an empty edit is valid — every field is optional', () => {
    accepts(updateSetSchema, {})
  })
})

describe('overrideFatigueSchema', () => {
  test('accepts 0..100', () => {
    accepts(overrideFatigueSchema, { fatigueLevel: 0 })
    accepts(overrideFatigueSchema, { fatigueLevel: 100 })
  })

  test('rejects what the old hand-written check let through', () => {
    // An absent field or a string once passed the hand-written range check
    rejects(overrideFatigueSchema, {})
    rejects(overrideFatigueSchema, { fatigueLevel: undefined })
    rejects(overrideFatigueSchema, { fatigueLevel: '80' })
    rejects(overrideFatigueSchema, { fatigueLevel: null })
  })

  test('still rejects an out-of-range number', () => {
    rejects(overrideFatigueSchema, { fatigueLevel: -1 })
    rejects(overrideFatigueSchema, { fatigueLevel: 101 })
  })
})

describe('profile schemas', () => {
  test('bodyweight is bounded, because calisthenics load is scored against it', () => {
    accepts(updateProfileSchema, { weight: 82 })
    rejects(updateProfileSchema, { weight: 7 })
    rejects(updateProfileSchema, { weight: 0 })
    rejects(updateProfileSchema, { weight: 900 })
  })

  test('a partial profile edit stays partial', () => {
    accepts(updateProfileSchema, {})
    accepts(updateProfileSchema, { name: 'Kostas' })
  })

  test('sleep duration must be a real night', () => {
    accepts(logSleepSchema, { durationMin: 450 })
    rejects(logSleepSchema, { durationMin: 0 })
    rejects(logSleepSchema, { durationMin: 1441 })
    rejects(logSleepSchema, {})
  })

  test('sleep score is 0..100 or absent', () => {
    accepts(logSleepSchema, { durationMin: 450, sleepScore: null })
    rejects(logSleepSchema, { durationMin: 450, sleepScore: 101 })
  })

  test('nutrition needs a date it can actually parse', () => {
    accepts(logNutritionSchema, { logDate: '2026-08-23', proteinG: 150 })
    rejects(logNutritionSchema, {})
    rejects(logNutritionSchema, { logDate: '' })
    rejects(logNutritionSchema, { logDate: '2026-08-23', calories: -500 })
  })
})
