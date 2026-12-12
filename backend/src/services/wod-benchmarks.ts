import type { WodSpec } from './wod.service'

/**
 * The benchmark WODs every box knows, as published by CrossFit: the "Girls"
 * and a few Hero WODs. Code, not database rows: they're the same for
 * everyone, and a fix here reaches every athlete. A result keeps the key
 * ('fran'…), so each repeat compares with the last ones.
 *
 * Movements name catalogue exercises; services/wod-records.service.ts swaps
 * the names for ids (a name the catalogue doesn't have stays a text line).
 * Rx loads in kg, men's first, women's in `weightKgF` (the usual lb
 * standards, rounded: 95/65 lb = 43/29 kg, 135/95 lb = 61/43 kg).
 */

export interface Benchmark {
  key: string
  name: string
  kind: 'girl' | 'hero'
  spec: Omit<WodSpec, 'movements'> & {
    movements: (WodSpec['movements'][number] & { weightKgF?: number })[]
  }
}

export const BENCHMARKS: Benchmark[] = [
  {
    key: 'fran', name: 'Fran', kind: 'girl',
    spec: {
      format: 'fortime', scheme: [21, 15, 9],
      movements: [
        { name: 'Barbell Thruster', weightKg: 43, weightKgF: 29 },
        { name: 'Pull-Up' },
      ],
    },
  },
  {
    key: 'grace', name: 'Grace', kind: 'girl',
    spec: { format: 'fortime', movements: [{ name: 'Clean and Jerk', reps: 30, weightKg: 61, weightKgF: 43 }] },
  },
  {
    key: 'isabel', name: 'Isabel', kind: 'girl',
    spec: { format: 'fortime', movements: [{ name: 'Snatch', reps: 30, weightKg: 61, weightKgF: 43 }] },
  },
  {
    key: 'helen', name: 'Helen', kind: 'girl',
    spec: {
      format: 'fortime', rounds: 3,
      movements: [
        { name: 'Run', distanceM: 400 },
        { name: 'Kettlebell Swing', reps: 21, weightKg: 24, weightKgF: 16 },
        { name: 'Pull-Up', reps: 12 },
      ],
    },
  },
  {
    key: 'cindy', name: 'Cindy', kind: 'girl',
    spec: {
      format: 'amrap', capSec: 20 * 60,
      movements: [{ name: 'Pull-Up', reps: 5 }, { name: 'Push-Up', reps: 10 }, { name: 'Air Squat', reps: 15 }],
    },
  },
  {
    key: 'mary', name: 'Mary', kind: 'girl',
    spec: {
      format: 'amrap', capSec: 20 * 60,
      movements: [
        { name: 'Handstand Push-Up', reps: 5 },
        { name: 'Single Leg Squat (Pistol) Male', reps: 10 },
        { name: 'Pull-Up', reps: 15 },
      ],
    },
  },
  {
    key: 'chelsea', name: 'Chelsea', kind: 'girl',
    spec: {
      format: 'emom', intervalSec: 60, rounds: 30,
      movements: [{ name: 'Pull-Up', reps: 5 }, { name: 'Push-Up', reps: 10 }, { name: 'Air Squat', reps: 15 }],
    },
  },
  {
    key: 'diane', name: 'Diane', kind: 'girl',
    spec: {
      format: 'fortime', scheme: [21, 15, 9],
      movements: [{ name: 'Barbell Deadlift', weightKg: 102, weightKgF: 70 }, { name: 'Handstand Push-Up' }],
    },
  },
  {
    key: 'elizabeth', name: 'Elizabeth', kind: 'girl',
    spec: {
      format: 'fortime', scheme: [21, 15, 9],
      movements: [{ name: 'Clean', weightKg: 61, weightKgF: 43 }, { name: 'Ring Dips' }],
    },
  },
  {
    key: 'karen', name: 'Karen', kind: 'girl',
    spec: { format: 'fortime', movements: [{ name: 'Wall Ball', reps: 150, weightKg: 9, weightKgF: 6 }] },
  },
  {
    key: 'annie', name: 'Annie', kind: 'girl',
    spec: {
      format: 'fortime', scheme: [50, 40, 30, 20, 10],
      movements: [{ name: 'Double Under' }, { name: 'Sit-Up' }],
    },
  },
  {
    key: 'jackie', name: 'Jackie', kind: 'girl',
    spec: {
      format: 'fortime',
      movements: [
        { name: 'Rowing', distanceM: 1000 },
        { name: 'Barbell Thruster', reps: 50, weightKg: 20, weightKgF: 15 },
        { name: 'Pull-Up', reps: 30 },
      ],
    },
  },
  {
    key: 'nancy', name: 'Nancy', kind: 'girl',
    spec: {
      format: 'fortime', rounds: 5,
      movements: [{ name: 'Run', distanceM: 400 }, { name: 'Barbell Overhead Squat', reps: 15, weightKg: 43, weightKgF: 29 }],
    },
  },
  {
    key: 'kelly', name: 'Kelly', kind: 'girl',
    spec: {
      format: 'fortime', rounds: 5,
      movements: [
        { name: 'Run', distanceM: 400 },
        { name: 'Box Jump', reps: 30, note: '61 / 51 cm' },
        { name: 'Wall Ball', reps: 30, weightKg: 9, weightKgF: 6 },
      ],
    },
  },
  {
    key: 'murph', name: 'Murph', kind: 'hero',
    spec: {
      format: 'fortime',
      movements: [
        { name: 'Run', distanceM: 1600 },
        { name: 'Pull-Up', reps: 100, note: 'partition as needed' },
        { name: 'Push-Up', reps: 200 },
        { name: 'Air Squat', reps: 300 },
        { name: 'Run', distanceM: 1600, note: 'with a 9 / 6 kg vest for Rx' },
      ],
    },
  },
  {
    key: 'dt', name: 'DT', kind: 'hero',
    spec: {
      format: 'fortime', rounds: 5,
      movements: [
        { name: 'Barbell Deadlift', reps: 12, weightKg: 70, weightKgF: 47 },
        { name: 'Hang Power Clean', reps: 9, weightKg: 70, weightKgF: 47 },
        { name: 'Push Jerk', reps: 6, weightKg: 70, weightKgF: 47 },
      ],
    },
  },
]

export const benchmarkByKey = (key: string) => BENCHMARKS.find((b) => b.key === key) ?? null
