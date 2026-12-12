import { Prisma } from '@prisma/client'
import prisma from '../lib/prisma'
import {
  LIMITS, TemplateExerciseInput, TemplateValidationError, createTemplate, listScheduled,
  listTemplates, scheduleTemplate, validateTemplateInput,
} from './template.service'
import {
  CustomExerciseError, createCustomExercise, prepareCustomExercise,
} from './custom-exercise.service'
import { getInsights, getOverview, getWeightliftingSummary, loggableLifts } from './weightlifting-records.service'
import { readableMaxes } from './ai-focus.service'
import { WodError, benchmarkFor, prepareWod, saveWod, wodHistoryForCoach } from './wod-records.service'
import { WOD_FORMATS, type WodSpec } from './wod.service'
import { BENCHMARKS } from './wod-benchmarks'
import { wodSpecSchema } from '../schemas/wod.schema'
import { focusOf } from '../lib/trainingFocus'

/**
 * The AI coach's tools and its safety model.
 *
 *   READ tools run immediately, always scoped to the caller's userId (never
 *   supplied by the model), and change nothing.
 *   WRITE tools never touch the app's tables: they validate a draft, store it
 *   as an AiProposal and return a card the athlete must tap. An invented id or
 *   misheard weight would otherwise become training history.
 *
 * Nothing here deletes, edits a performed set, changes security settings or
 * sends a notification.
 */

/** How long a drafted card stays applicable. */
export const PROPOSAL_TTL_MS = 30 * 60 * 1000

/** Caps tool calls per message. */
export const MAX_TOOL_CALLS_PER_MESSAGE = 6

const READ_TOOLS = [
  'search_exercises',
  'get_workout_history',
  'get_exercise_progress',
  'get_muscle_volume',
  'get_recent_nutrition',
  'get_recent_sleep',
  'list_templates',
  'list_scheduled',
  'get_weightlifting',
  'get_wod_history',
] as const

const WRITE_TOOLS = ['propose_workout', 'propose_schedule', 'propose_exercise', 'propose_wod'] as const

export const isWriteTool = (name: string): boolean =>
  (WRITE_TOOLS as readonly string[]).includes(name)

export const isKnownTool = (name: string): boolean =>
  isWriteTool(name) || (READ_TOOLS as readonly string[]).includes(name)

// ── declarations ──────────────────────────────────────────────────────────

const setSchema = {
  type: 'object',
  properties: {
    reps: { type: 'integer', description: 'Reps. For mobility, seconds held. For a WOD movement, reps per round.' },
    weight: { type: 'number', description: 'Kilograms. 0 for bodyweight.' },
    rpe: { type: 'number', description: 'Target effort 1-10.' },
    restSeconds: { type: 'integer', description: 'Rest after this set.' },
    distance: { type: 'number', description: 'Metres, for cardio or a WOD.' },
    time: { type: 'integer', description: 'Seconds, for cardio, holds or a time cap.' },
    rounds: { type: 'number', description: 'Target rounds, for a WOD.' },
  },
} as const

/** The names the coach should write WOD movements with (each one is matched, see wod.service ALIASES) */
export const WOD_MOVEMENT_NAMES = [
  'Pull-Up', 'Chest-to-Bar Pull-Up', 'Push-Up', 'Air Squat', 'Burpee', 'Box Jump', 'Wall Ball', 'Double Under',
  'Kettlebell Swing', 'Toes-to-Bar', 'Sit-Up', 'Handstand Push-Up', 'Muscle Up', 'Bar Muscle-Up', 'Ring Dips',
  'Walking Lunge', 'Barbell Thruster', 'Dumbbell Thruster', 'Barbell Deadlift', 'Power Clean', 'Hang Power Clean',
  'Clean and Jerk', 'Snatch', 'Power Snatch', 'Barbell Overhead Squat', 'Barbell Front Squat', 'Push Jerk',
  'Barbell Push Press', 'Dumbbell One Arm Snatch', 'Devil Press', 'Rope Climb', 'Burpee Box Jump Over',
  'Run', 'Rowing', 'Ski Erg', 'Assault Bike', 'Jump Rope',
]
const WOD_NAME_HINT = WOD_MOVEMENT_NAMES.join(', ')

/** A tool declaration in plain JSON Schema, provider-neutral. */
export interface ToolDeclaration {
  name: string
  description: string
  parameters: Record<string, unknown>
}

export const TOOL_DECLARATIONS: ToolDeclaration[] = [
  {
    name: 'search_exercises',
    description:
      'Search the exercise catalogue. Call this before proposing any workout — it returns the real exercise ids that a plan must be built from. Never invent an id.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Name or part of a name, e.g. "romanian deadlift". Or a body region or muscle — "upper body", "legs", "push", "chest" — for the movements that train it.',
        },
        modality: {
          type: 'string',
          description: 'One of Strength, Weightlifting, Calisthenics, Cardio, WOD, Mobility. Weightlifting is the Olympic lifts and their variants (snatch, clean, jerk, pulls, overhead squats).',
        },
        muscle: { type: 'string', description: 'Muscle name, e.g. "Hamstrings".' },
        limit: { type: 'integer', description: 'Max results, default 15.' },
      },
    },
  },
  {
    name: 'get_workout_history',
    description:
      'Past training sessions with their exercises and sets, plus any note the athlete wrote against an exercise (pain, form, how it felt). Use for questions about what was done, when, how heavy, and how it went.',
    parameters: {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'How far back to look. Default 30, max 365.' },
        exerciseName: { type: 'string', description: 'Only sessions containing this exercise.' },
        limit: { type: 'integer', description: 'Max sessions, default 10.' },
      },
    },
  },
  {
    name: 'get_weightlifting',
    description:
      'The athlete\'s Olympic weightlifting: experience, the max of each lift (and whether it is an estimate), recent lifting sessions set by set (weight, reps, reps made, how received, why missed), miss patterns, and how often they make lifts at each % of their max. Use for anything about the snatch, clean, jerk, their maxes, misses or what to lift next.',
    parameters: {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'Days of sessions to include, default 28, max 180 (at most 12 sessions).' },
        lift: { type: 'string', description: 'Only sessions with this lift, e.g. "snatch" or "power clean".' },
      },
    },
  },
  {
    name: 'get_wod_history',
    description:
      'The athlete\'s WODs (metcons): recent results with score, Rx or scaled, feel and length; their best at each benchmark (Fran, Cindy…) and each saved WOD; their saved WOD names. Use before writing a WOD, to pitch it right, and for "what was my Fran time" questions.',
    parameters: {
      type: 'object',
      properties: {
        limit: { type: 'integer', description: 'Recent results to include, default 12, max 40.' },
      },
    },
  },
  {
    name: 'get_exercise_progress',
    description:
      'Estimated one-rep max over time plus the best recent sets for one exercise. Use for "am I getting stronger" and PR questions.',
    parameters: {
      type: 'object',
      properties: { exerciseName: { type: 'string', description: 'Exercise to trace.' } },
      required: ['exerciseName'],
    },
  },
  {
    name: 'get_muscle_volume',
    description: 'Sets performed per muscle per week. Use for balance, neglect and overload questions.',
    parameters: {
      type: 'object',
      properties: { weeks: { type: 'integer', description: 'Weeks back, default 8, max 26.' } },
    },
  },
  {
    name: 'get_recent_nutrition',
    description: 'Logged nutrition totals per day.',
    parameters: {
      type: 'object',
      properties: { days: { type: 'integer', description: 'Days back, default 7, max 90.' } },
    },
  },
  {
    name: 'get_recent_sleep',
    description: 'Logged sleep per night.',
    parameters: {
      type: 'object',
      properties: { days: { type: 'integer', description: 'Days back, default 7, max 90.' } },
    },
  },
  {
    name: 'list_templates',
    description: 'The athlete\'s saved workout plans, with how often each has been performed.',
    parameters: {
      type: 'object',
      properties: { includeArchived: { type: 'boolean', description: 'Include archived plans.' } },
    },
  },
  {
    name: 'list_scheduled',
    description: 'Workouts currently on standby with a date, and their reminders.',
    parameters: { type: 'object', properties: {} },
  },

  // ── drafting ──
  {
    name: 'propose_workout',
    description:
      'Draft a workout for the athlete to review. This does NOT save anything — it shows them a card they must tap to accept. Always call search_exercises first so every exerciseId is real. Optionally include a date to offer scheduling on the same card.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Short name, e.g. "Upper push - moderate".' },
        notes: { type: 'string', description: 'One line on the intent of the session.' },
        exercises: {
          type: 'array',
          description: 'In the order they should be performed.',
          items: {
            type: 'object',
            properties: {
              exerciseId: { type: 'string', description: 'A real id from search_exercises.' },
              notes: { type: 'string' },
              sets: { type: 'array', items: setSchema },
            },
            required: ['exerciseId', 'sets'],
          },
        },
        scheduledFor: { type: 'string', description: 'ISO 8601 datetime to place it on, if the athlete asked for a date.' },
        reminderAt: { type: 'string', description: 'ISO 8601 datetime for a reminder. Requires scheduledFor.' },
      },
      required: ['name', 'exercises'],
    },
  },
  {
    name: 'propose_wod',
    description:
      'Draft a WOD (metcon: AMRAP, for time, EMOM, intervals/Tabata, Death By) for the athlete. Does NOT save anything: it shows a card from which they start it live with the app\'s timer, log a result after doing it, or save it. Use this, never propose_workout, for any WOD or metcon. For a named benchmark pass only `benchmark` (the app fills the standard workout at their Rx loads). Write movements by their usual names; the app matches them to its catalogue ('
      + WOD_NAME_HINT + '); search_exercises is only needed for something unusual. A movement it cannot match is kept as text.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Short name, e.g. "Engine builder" or the benchmark name.' },
        notes: { type: 'string', description: 'One line: the intended stimulus and how to pace or scale it.' },
        benchmark: { type: 'string', description: 'A benchmark key instead of writing it out: ' + BENCHMARKS.map(b => b.key).join(', ') + '.' },
        format: { type: 'string', enum: [...WOD_FORMATS], description: 'amrap | fortime | emom | intervals | deathby.' },
        timeCapMinutes: { type: 'number', description: 'AMRAP: its length (required). For time / Death By: an optional cap.' },
        rounds: { type: 'integer', description: 'For time: rounds of the movement list. EMOM / intervals: how many intervals (required for EMOM).' },
        repScheme: { type: 'array', items: { type: 'integer' }, description: 'For time with a descending ladder, e.g. [21, 15, 9]: reps of EVERY movement in each round; leave the movements\' reps out.' },
        intervalSeconds: { type: 'integer', description: 'EMOM / Death By: interval length, default 60.' },
        workSeconds: { type: 'integer', description: 'Intervals: work time, e.g. 20 for Tabata.' },
        restSeconds: { type: 'integer', description: 'Intervals: rest time, e.g. 10 for Tabata.' },
        alternate: { type: 'boolean', description: 'EMOM: one movement per interval, in turn, instead of all of them every interval.' },
        movements: {
          type: 'array',
          description: 'In order. Per round for AMRAP / for time; per interval for EMOM.',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'e.g. "Pull-Up", "Wall Ball", "Rowing", "Barbell Thruster".' },
              exerciseId: { type: 'string', description: 'Optional: an id from search_exercises.' },
              reps: { type: 'integer', description: 'Reps. Not for runs or machines: use distanceM or calories there.' },
              weightKg: { type: 'number', description: 'Load in kg (the Rx for their gender); omit for bodyweight.' },
              distanceM: { type: 'number', description: 'Metres, for runs and rows.' },
              calories: { type: 'integer', description: 'Calories, for the rower, ski or bike.' },
              note: { type: 'string', description: 'Short: box height, scaling, standard.' },
            },
            required: ['name'],
          },
        },
      },
      required: ['name'],
    },
  },
  {
    name: 'propose_schedule',
    description:
      'Draft putting an EXISTING saved plan on a date. Does NOT save — the athlete taps to accept. Get the templateId from list_templates.',
    parameters: {
      type: 'object',
      properties: {
        templateId: { type: 'string', description: 'A real id from list_templates.' },
        scheduledFor: { type: 'string', description: 'ISO 8601 datetime.' },
        reminderAt: { type: 'string', description: 'ISO 8601 datetime for the reminder.' },
      },
      required: ['templateId', 'scheduledFor'],
    },
  },
  {
    name: 'propose_exercise',
    description:
      'Draft a NEW custom exercise for the athlete to review, for a movement that search_exercises could not find. Does NOT save — they tap to accept. Always search first; if a close match already exists, use it instead of inventing a duplicate. Never guess on the athlete\'s behalf: if you do not know which muscles the movement works, ask them.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'What the movement is called, e.g. "Bulgarian Split Squat".' },
        modality: {
          type: 'string',
          description: 'One of: Strength, Calisthenics, Cardio, WOD, Mobility.',
        },
        description: {
          type: 'string',
          description: 'How to perform it — setup and the cues that matter. A couple of sentences.',
        },
        muscles: {
          type: 'array',
          description: 'The muscles worked. At least one must be primary.',
          items: {
            type: 'object',
            properties: {
              muscle: {
                type: 'string',
                description: 'Muscle name, e.g. "Quadriceps", "Lats", "Lower Back".',
              },
              role: {
                type: 'string',
                description: '"primary" if the movement is really for this muscle, "secondary" if it only assists.',
              },
            },
            required: ['muscle', 'role'],
          },
        },
        categories: { type: 'array', items: { type: 'string' }, description: 'Category names, e.g. "Legs".' },
        equipment: { type: 'array', items: { type: 'string' }, description: 'Equipment names needed, e.g. "Dumbbell".' },
      },
      required: ['name', 'modality', 'muscles'],
    },
  },
]

// ── helpers ───────────────────────────────────────────────────────────────

const intArg = (value: unknown, fallback: number, max: number) => {
  const n = Math.floor(Number(value))
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : fallback
}

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000)

/** Parse a model-supplied timestamp; null when unusable. */
const parseDate = (value: unknown): Date | null => {
  if (typeof value !== 'string' || !value.trim()) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const describeSet = (set: {
  reps: number | null; weight: number | null; rpe: number | null
  restSeconds: number | null; distance: number | null; time: number | null; rounds: number | null
}) => {
  const parts: string[] = []
  if (set.reps != null) parts.push(`${set.reps} reps`)
  if (set.weight != null && set.weight > 0) parts.push(`${set.weight}kg`)
  if (set.distance != null) parts.push(`${set.distance}m`)
  if (set.time != null) parts.push(`${set.time}s`)
  if (set.rounds != null) parts.push(`${set.rounds} rounds`)
  if (set.rpe != null) parts.push(`RPE ${set.rpe}`)
  return parts.join(' · ')
}

/**
 * Body regions and shorthand the model searches by. No exercise is named
 * "upper body" or "legs", so a name search finds nothing and the model spends
 * every round narrowing down one movement at a time, never reaching a draft.
 */
const REGION_MUSCLES: Record<string, string[]> = {
  'upper body': ['Chest', 'Back', 'Lats', 'Shoulders', 'Traps', 'Biceps', 'Triceps'],
  'lower body': ['Quadriceps', 'Hamstrings', 'Glutes', 'Calves'],
  'full body': ['Chest', 'Back', 'Shoulders', 'Quadriceps', 'Hamstrings', 'Glutes', 'Abs'],
  'upper back': ['Back', 'Lats', 'Traps'],
  legs: ['Quadriceps', 'Hamstrings', 'Glutes', 'Calves'],
  leg: ['Quadriceps', 'Hamstrings', 'Glutes', 'Calves'],
  push: ['Chest', 'Shoulders', 'Triceps'],
  pull: ['Back', 'Lats', 'Traps', 'Biceps'],
  arms: ['Biceps', 'Triceps', 'Forearms'],
  core: ['Abs', 'Obliques', 'Lower Back'],
  quads: ['Quadriceps'],
  hams: ['Hamstrings'],
  delts: ['Shoulders'],
  pecs: ['Chest'],
  calf: ['Calves'],
}

/** Words that name no movement: "upper body exercises", "leg day". */
const FILLER_WORDS = new Set([
  'and', 'for', 'body', 'day', 'workout', 'workouts', 'exercise', 'exercises',
  'training', 'session', 'movement', 'movements', 'muscle', 'muscles',
])

/**
 * The muscles a query names when it names nothing else — "upper body", "chest
 * and triceps", "leg day". Null for a movement such as "chest press", which the
 * name search handles.
 */
export const muscleQueryTargets = (query: string, muscleNames: string[]): string[] | null => {
  let rest = query.toLowerCase().replace(/[^a-z]+/g, ' ')
  const targets = new Set<string>()

  const phrases: [string, string[]][] = [
    ...Object.entries(REGION_MUSCLES),
    // "Biceps" is also searched as "bicep"
    ...muscleNames.flatMap(name => {
      const lower = name.toLowerCase()
      const forms = lower.endsWith('s') ? [lower, lower.slice(0, -1)] : [lower]
      return forms.map(form => [form, [name]] as [string, string[]])
    }),
  ]

  // Longest first, so "lower back" is not read as "back"
  for (const [phrase, muscles] of phrases.sort((a, b) => b[0].length - a[0].length)) {
    const remaining = rest.replace(new RegExp(`\\b${phrase}\\b`, 'g'), ' ')
    if (remaining === rest) continue
    rest = remaining
    muscles.forEach(muscle => targets.add(muscle))
  }

  const leftover = rest.split(' ').filter(word => word && !FILLER_WORDS.has(word))
  return targets.size > 0 && leftover.length === 0 ? [...targets] : null
}

/** Impact at or above which a muscle counts as a movement's prime mover. */
const PRIMARY_IMPACT = 0.7

/**
 * What a session is built from; stretches and cardio rank after these. A
 * weightlifting-focused athlete builds from the Olympic lifts too.
 */
const LIFTING_MODALITIES = new Set(['Strength', 'Calisthenics'])
const WEIGHTLIFTER_MODALITIES = new Set(['Strength', 'Calisthenics', 'Weightlifting'])

/**
 * A query that is just a kind of training ("weightlifting", "olympic lifts")
 * lists that modality. Matched by name it found nothing — no exercise is
 * called "weightlifting" — which is how the coach came to say it had no
 * access to the lifts.
 */
const MODALITY_QUERIES: Record<string, string> = {
  weightlifting: 'Weightlifting', 'olympic lifting': 'Weightlifting', 'olympic lifts': 'Weightlifting',
  'olympic lift': 'Weightlifting', olympic: 'Weightlifting', oly: 'Weightlifting', 'olympic weightlifting': 'Weightlifting',
  strength: 'Strength', calisthenics: 'Calisthenics', cardio: 'Cardio', wod: 'WOD', mobility: 'Mobility',
}

type FoundExercise = Prisma.ExerciseGetPayload<{
  include: { modality: true; muscleLinks: { include: { muscle: true } } }
}>

/**
 * Up to `limit` movements taken in turn from each target muscle, so "upper
 * body" is not fifteen chest presses. Strongest prime movers first, and lifts
 * before stretches unless the model asked for a modality.
 */
const spreadAcrossMuscles = (
  found: FoundExercise[], targets: string[], limit: number, firstTier: Set<string> | null
): FoundExercise[] => {
  const impactOn = (exercise: FoundExercise, muscle: string) =>
    exercise.muscleLinks.find(link => link.muscle.name === muscle)?.impactFactor ?? 0
  const tierOf = (exercise: FoundExercise) =>
    firstTier && !firstTier.has(exercise.modality.name) ? 1 : 0

  // Each movement is listed once, under the target it works hardest
  const byMuscle = new Map(targets.map(muscle => [muscle, [] as FoundExercise[]]))
  for (const exercise of found) {
    const main = targets.reduce((best, muscle) =>
      impactOn(exercise, muscle) > impactOn(exercise, best) ? muscle : best)
    byMuscle.get(main)!.push(exercise)
  }
  for (const [muscle, list] of byMuscle) {
    list.sort((a, b) => impactOn(b, muscle) - impactOn(a, muscle) || a.name.localeCompare(b.name))
  }

  const picked: FoundExercise[] = []
  for (const tier of [0, 1]) {
    const queues = [...byMuscle.values()].map(list => list.filter(e => tierOf(e) === tier))
    while (picked.length < limit && queues.some(queue => queue.length > 0)) {
      for (const queue of queues) {
        const next = queue.shift()
        if (next && picked.length < limit) picked.push(next)
      }
    }
  }
  return picked
}

const describeExercise = (exercise: FoundExercise) => ({
  exerciseId: exercise.id,
  name: exercise.name,
  modality: exercise.modality.name,
  muscles: exercise.muscleLinks.map(m => m.muscle.name),
})

/**
 * Identical sets in a row as one line: ["39kg x3", "39kg x3", "39kg x3"] →
 * ["39kg x3, 3 sets"]. Halves a lifting log's size for the model, and reads
 * the way lifters write it.
 */
export const mergeRepeats = (lines: string[]): string[] => {
  const out: string[] = []
  let count = 0
  lines.forEach((line, i) => {
    count++
    if (lines[i + 1] !== line) {
      out.push(count > 1 ? `${line}, ${count} sets` : line)
      count = 0
    }
  })
  return out
}

// ── read execution ────────────────────────────────────────────────────────

/** Run a read tool, scoped to `userId` from the verified token. */
export const executeReadTool = async (
  userId: string,
  name: string,
  args: Record<string, any>
): Promise<object> => {
  switch (name) {
    case 'search_exercises': {
      const limit = intArg(args.limit, 15, 40)
      const query = typeof args.query === 'string' ? args.query.trim() : ''
      const modalityFilter = args.modality
        ? { modality: { name: { equals: String(args.modality), mode: 'insensitive' as const } } }
        : {}

      const wholeModality = !args.modality && !args.muscle
        ? MODALITY_QUERIES[query.toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim()]
        : undefined
      if (wholeModality) {
        const exercises = await prisma.exercise.findMany({
          where: { modality: { name: wholeModality }, OR: [{ createdByUserId: null }, { createdByUserId: userId }] },
          include: { modality: true, muscleLinks: { include: { muscle: true } } },
          take: limit,
          orderBy: { name: 'asc' },
        })
        return {
          count: exercises.length,
          note: `"${query}" names a kind of training: these are ${wholeModality} movements. Search a name ("snatch", "clean") to narrow it.`,
          exercises: exercises.map(describeExercise),
        }
      }

      // A region or muscle ("upper body", "legs", "chest") is answered with the
      // movements that train it. An explicit muscle filter takes precedence.
      const muscleNames = query && !args.muscle
        ? (await prisma.muscle.findMany({ select: { name: true } })).map(m => m.name)
        : []
      const targets = muscleNames.length > 0 ? muscleQueryTargets(query, muscleNames) : null

      if (targets) {
        const found = await prisma.exercise.findMany({
          where: {
            muscleLinks: {
              some: { impactFactor: { gte: PRIMARY_IMPACT }, muscle: { name: { in: targets } } },
            },
            ...modalityFilter,
            OR: [{ createdByUserId: null }, { createdByUserId: userId }],
          },
          include: { modality: true, muscleLinks: { include: { muscle: true } } },
        })
        // Without a modality asked for, lifts rank before stretches and cardio
        const profile = args.modality ? null : await prisma.userProfile.findUnique({ where: { userId }, select: { trainingFocus: true } })
        const firstTier = args.modality ? null
          : focusOf(profile?.trainingFocus) === 'weightlifting' ? WEIGHTLIFTER_MODALITIES : LIFTING_MODALITIES
        const exercises = spreadAcrossMuscles(found, targets, limit, firstTier)

        return {
          count: exercises.length,
          note: `"${query}" was matched by muscle (${targets.join(', ')}): these are movements that work them, enough to build a session from.`,
          exercises: exercises.map(describeExercise),
        }
      }

      // Each word matched independently, so word order and extra words don't matter
      const terms = query.toLowerCase().split(/\s+/).filter(Boolean)

      const runSearch = (words: string[]) => prisma.exercise.findMany({
        where: {
          ...(words.length > 0
            ? { AND: words.map(word => ({ name: { contains: word, mode: 'insensitive' as const } })) }
            : {}),
          ...modalityFilter,
          ...(args.muscle
            ? { muscleLinks: { some: { muscle: { name: { equals: String(args.muscle), mode: 'insensitive' as const } } } } }
            : {}),
          // Catalogue movements plus this athlete's own
          OR: [{ createdByUserId: null }, { createdByUserId: userId }],
        },
        include: { modality: true, muscleLinks: { include: { muscle: true } } },
        take: limit,
        orderBy: { name: 'asc' },
      })

      let exercises = await runSearch(terms)
      let widenedTo: string | null = null

      // Nothing found: retry with singular words, then the longest single word
      if (exercises.length === 0 && terms.length > 0) {
        const singular = terms.map(t => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t))
        exercises = await runSearch(singular)
        if (exercises.length > 0) widenedTo = singular.join(' ')

        if (exercises.length === 0) {
          const longest = singular.reduce((a, b) => (b.length > a.length ? b : a), '')
          if (longest.length >= 3) {
            exercises = await runSearch([longest])
            if (exercises.length > 0) widenedTo = longest
          }
        }
      }

      return {
        count: exercises.length,
        // Tell the model what happened and what to try next
        ...(widenedTo ? { note: `No exact match for "${query}" — showing results for "${widenedTo}" instead.` } : {}),
        ...(exercises.length === 0
          ? { hint: `Nothing matched "${query}". Search again with one distinctive word (e.g. "squat" rather than "barbell squat"), or use the muscle filter. Do not invent an exerciseId.` }
          : {}),
        exercises: exercises.map(describeExercise),
      }
    }

    case 'get_workout_history': {
      const days = intArg(args.days, 30, 365)
      const limit = intArg(args.limit, 10, 30)
      const exerciseName = typeof args.exerciseName === 'string' ? args.exerciseName.trim() : ''

      const sessions = await prisma.workoutSession.findMany({
        where: {
          userId,
          dateTime: { gte: daysAgo(days) },
          ...(exerciseName
            ? { workoutExercises: { some: { exercise: { name: { contains: exerciseName, mode: 'insensitive' as const } } } } }
            : {}),
        },
        include: {
          workoutExercises: {
            orderBy: { orderIndex: 'asc' },
            include: {
              exercise: { select: { name: true } },
              sets: {
                orderBy: { setNumber: 'asc' },
                include: { strength: true, calisthenics: true, cardio: true, wod: true, mobility: true },
              },
            },
          },
        },
        orderBy: { dateTime: 'desc' },
        take: limit,
      })

      return {
        count: sessions.length,
        sessions: sessions.map(s => ({
          date: s.dateTime.toISOString().slice(0, 10),
          durationMin: s.duration ? Math.round(s.duration / 60) : null,
          avgRpe: s.avgRpe,
          totalVolumeKg: s.totalVolume ? Math.round(s.totalVolume) : null,
          notes: s.notes,
          exercises: s.workoutExercises.map(we => ({
            name: we.exercise.name,
            // The athlete's own note on the exercise
            notes: we.notes,
            sets: we.sets.map(set => ({
              reps: set.strength?.reps ?? set.calisthenics?.reps ?? set.wod?.reps ?? null,
              weightKg: set.strength?.weight ?? set.calisthenics?.addedWeight ?? null,
              distanceM: set.cardio?.distance ?? set.wod?.distance ?? null,
              seconds: set.cardio?.time ?? set.wod?.time ?? set.mobility?.time ?? set.calisthenics?.time ?? null,
              rounds: set.wod?.rounds ?? null,
              rpe: set.rpe,
            })),
          })),
        })),
      }
    }

    case 'get_wod_history':
      return wodHistoryForCoach(userId, intArg(args.limit, 12, 40))

    case 'get_weightlifting': {
      const days = intArg(args.days, 28, 180)
      const lift = typeof args.lift === 'string' ? args.lift.trim().toLowerCase() : ''
      const [summary, sessions, insights, { lifts, added }] = await Promise.all([
        getWeightliftingSummary(userId),
        getOverview(userId, days, 12),
        getInsights(userId),
        loggableLifts(userId),
      ])

      // Names: the catalogue's, plus exercises the athlete added to their list
      const names = new Map([...lifts].map(([id, l]) => [id, l.name]))
      if (added.size > 0) {
        const rows = await prisma.exercise.findMany({ where: { id: { in: [...added] } }, select: { id: true, name: true } })
        rows.forEach(r => names.set(r.id, r.name))
      }
      const nameOf = (id: string) => names.get(id) ?? 'Unknown lift'

      // One string per set keeps this compact: "85kg x2, made 1 (power), missed: forward"
      const setLine = (s: { weight: number; reps: number; madeReps: number; receive: string | null; missReason: string | null }) =>
        `${s.weight}kg x${s.reps}${s.madeReps < s.reps ? `, made ${s.madeReps}` : ''}${s.receive ? ` (${s.receive})` : ''}${s.missReason ? `, missed: ${s.missReason}` : ''}`

      const shown = sessions
        .map(session => ({
          date: session.date.toISOString().slice(0, 10),
          rpe: session.rpe,
          ...(session.note ? { note: session.note } : {}),
          lifts: session.lifts
            .map(l => ({
              lift: l.complex ? l.complex.parts.map(p => `${nameOf(p.exerciseId)} x${p.reps}`).join(' + ') : nameOf(l.exerciseId),
              ...(l.feel ? { feel: l.feel } : {}),
              sets: mergeRepeats(l.sets.map(setLine)),
            }))
            .filter(l => !lift || l.lift.toLowerCase().includes(lift)),
        }))
        .filter(session => session.lifts.length > 0)

      return {
        experience: summary.experience ?? 'not answered',
        maxes: readableMaxes(summary.maxes),
        note: 'Weights in kg. A % is only ever of the same lift family\'s max.',
        sessions: shown,
        ...(shown.length === 0 ? { hint: `No lifting logged in the last ${days} days${lift ? ` with "${args.lift}"` : ''}.` } : {}),
        misses: {
          lastDays: insights.days,
          ...insights.misses,
          byLift: insights.misses.byLift.map(m => ({ lift: nameOf(m.exerciseId), missed: m.missed })),
        },
        // How often they make classic singles at each % of the max
        comfort: insights.comfort
          .map(c => ({
            lift: nameOf(c.exerciseId),
            comfortableUpTo: c.comfortFrom,
            bands: c.bands.filter(b => b.attempts > 0).map(b => `${b.from}-${b.to}%: ${b.made}/${b.attempts} made`),
          }))
          .filter(c => c.bands.length > 0),
      }
    }

    case 'get_exercise_progress': {
      const exerciseName = String(args.exerciseName ?? '').trim()
      if (!exerciseName) return { error: 'exerciseName is required' }

      const exercise = await prisma.exercise.findFirst({
        where: { name: { contains: exerciseName, mode: 'insensitive' } },
        select: { id: true, name: true },
      })
      if (!exercise) return { found: false, message: `No exercise matching "${exerciseName}".` }

      const estimate = await prisma.exerciseStrengthEstimate.findFirst({
        where: { userId, exerciseId: exercise.id },
      })

      const sets = await prisma.workoutSet.findMany({
        where: {
          workoutExercise: { exerciseId: exercise.id, session: { userId } },
          strength: { isNot: null },
        },
        include: {
          strength: true,
          workoutExercise: { include: { session: { select: { dateTime: true } } } },
        },
        orderBy: { workoutExercise: { session: { dateTime: 'desc' } } },
        take: 40,
      })

      const performed = sets.map(s => ({
        date: s.workoutExercise.session.dateTime.toISOString().slice(0, 10),
        reps: s.strength!.reps,
        weightKg: s.strength!.weight,
        rpe: s.rpe,
      }))

      const heaviest = performed.reduce<typeof performed[number] | null>(
        (best, set) => (!best || set.weightKg > best.weightKg ? set : best), null
      )

      return {
        found: true,
        exercise: exercise.name,
        estimatedOneRepMaxKg: estimate?.e1rm ?? null,
        estimateUpdated: estimate?.updatedAt?.toISOString().slice(0, 10) ?? null,
        heaviestSet: heaviest,
        recentSets: performed.slice(0, 20),
      }
    }

    case 'get_muscle_volume': {
      const weeks = intArg(args.weeks, 8, 26)
      const since = daysAgo(weeks * 7)

      const workoutExercises = await prisma.workoutExercise.findMany({
        where: { session: { userId, dateTime: { gte: since } } },
        include: {
          exercise: { include: { muscleLinks: { include: { muscle: true } } } },
          sets: { select: { id: true } },
        },
      })

      const setsByMuscle = new Map<string, number>()
      for (const we of workoutExercises) {
        for (const link of we.exercise.muscleLinks) {
          setsByMuscle.set(
            link.muscle.name,
            (setsByMuscle.get(link.muscle.name) ?? 0) + we.sets.length
          )
        }
      }

      return {
        weeks,
        totalSets: Array.from(setsByMuscle.values()).reduce((a, b) => a + b, 0),
        perMuscle: Array.from(setsByMuscle.entries())
          .map(([muscle, sets]) => ({ muscle, sets, setsPerWeek: Math.round((sets / weeks) * 10) / 10 }))
          .sort((a, b) => b.sets - a.sets),
      }
    }

    case 'get_recent_nutrition': {
      const days = intArg(args.days, 7, 90)
      const logs = await prisma.nutritionLog.findMany({
        where: { userId, logDate: { gte: daysAgo(days) } },
        orderBy: { logDate: 'desc' },
      })
      return {
        count: logs.length,
        days: logs.map(l => ({
          date: l.logDate.toISOString().slice(0, 10),
          calories: l.calories,
          proteinG: l.proteinG,
          notes: l.notes,
        })),
      }
    }

    case 'get_recent_sleep': {
      const days = intArg(args.days, 7, 90)
      const logs = await prisma.sleepLog.findMany({
        where: { userId, sleepDate: { gte: daysAgo(days) } },
        orderBy: { sleepDate: 'desc' },
      })
      return {
        count: logs.length,
        nights: logs.map(l => ({
          date: l.sleepDate.toISOString().slice(0, 10),
          hours: Math.round((l.durationMin / 60) * 10) / 10,
          score: l.sleepScore,
        })),
      }
    }

    case 'list_templates': {
      const templates = await listTemplates(userId, { includeArchived: Boolean(args.includeArchived) })
      return {
        count: templates.length,
        templates: templates.map(t => ({
          templateId: t.id,
          name: t.name,
          source: t.source,
          archived: t.archivedAt !== null,
          timesPerformed: t.timesPerformed,
          lastPerformed: t.lastPerformedAt?.toISOString().slice(0, 10) ?? null,
          exercises: t.exercises.map(e => ({
            name: e.exercise.name,
            sets: e.sets.length,
            detail: e.sets.map(describeSet).join(' | '),
          })),
        })),
      }
    }

    case 'list_scheduled': {
      const scheduled = await listScheduled(userId, { status: 'standby' })
      return {
        count: scheduled.length,
        scheduled: scheduled.map(s => ({
          scheduledId: s.id,
          templateId: s.templateId,
          name: s.template.name,
          scheduledFor: s.scheduledFor.toISOString(),
          reminderAt: s.reminderAt?.toISOString() ?? null,
          status: s.status,
        })),
      }
    }

    default:
      return { error: `Unknown tool "${name}".` }
  }
}

// ── drafting ──────────────────────────────────────────────────────────────

export interface ProposalSummary {
  id: string
  kind: string
  title: string
  /** Human-readable lines the card renders. */
  lines: string[]
  scheduledFor: string | null
  reminderAt: string | null
  expiresAt: string
  /** A drafted WOD: what the app needs to start, log or open it */
  wod?: WodCard
}

export interface WodCard {
  name: string
  spec: WodSpec
  benchmark: string | null
  notes: string | null
  /** Set once saved to My WODs, so results link to it */
  wodId: string | null
}

/** A drafted WOD's card lines (English, like the other cards; the app draws its own) */
const wodCardLines = (card: WodCard): string[] => [
  ...(card.notes ? [card.notes] : []),
  ...card.spec.movements.map(m =>
    [m.distanceM ? `${m.distanceM} m` : m.calories ? `${m.calories} cal` : m.reps ? String(m.reps) : '', m.name, m.weightKg ? `@ ${m.weightKg} kg` : '']
      .filter(Boolean).join(' ')),
]

/** The tool's flat arguments → a WodSpec (validated by the shared schema) */
const wodSpecFromArgs = (args: Record<string, any>): WodSpec => {
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
  const raw = {
    format: args.format,
    capSec: num(args.timeCapMinutes) != null ? Math.round(num(args.timeCapMinutes)! * 60) : undefined,
    rounds: num(args.rounds),
    scheme: Array.isArray(args.repScheme) && args.repScheme.length ? args.repScheme : undefined,
    intervalSec: num(args.intervalSeconds),
    workSec: num(args.workSeconds),
    restSec: num(args.restSeconds),
    alternate: typeof args.alternate === 'boolean' ? args.alternate : undefined,
    movements: Array.isArray(args.movements) ? args.movements.map((m: any) => ({
      exerciseId: typeof m?.exerciseId === 'string' ? m.exerciseId : null,
      name: String(m?.name ?? '').trim(),
      reps: num(m?.reps), weightKg: num(m?.weightKg), distanceM: num(m?.distanceM),
      calories: num(m?.calories), note: typeof m?.note === 'string' ? m.note : undefined,
    })) : [],
  }
  const parsed = wodSpecSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new WodError(`${issue.path.join('.') || 'WOD'}: ${issue.message}`)
  }
  return parsed.data as WodSpec
}

/** A drafted workout's card: one line per movement, summarised by its first set. */
const workoutCardLines = (exercises: TemplateExerciseInput[], nameById: Map<string, string>) =>
  exercises.map(exercise => {
    const label = nameById.get(exercise.exerciseId) ?? 'Exercise'
    const summary = exercise.sets.map(s => describeSet({
      reps: s.reps ?? null, weight: s.weight ?? null, rpe: s.rpe ?? null,
      restSeconds: s.restSeconds ?? null, distance: s.distance ?? null,
      time: s.time ?? null, rounds: s.rounds ?? null,
    })).filter(Boolean)
    return `${label} — ${exercise.sets.length} × (${summary[0] ?? 'as planned'})`
  })

/** A drafted exercise's card, from the payload that would be saved. */
const exerciseCardLines = (draft: {
  name: string; modality: string; description: string | null
  muscles: { muscle: string; role: string }[]
}) => {
  const primary = draft.muscles.filter(m => m.role === 'primary').map(m => m.muscle)
  const secondary = draft.muscles.filter(m => m.role === 'secondary').map(m => m.muscle)
  return [
    `${draft.modality} · ${draft.name}`,
    `Primary: ${primary.join(', ')}`,
    ...(secondary.length ? [`Secondary: ${secondary.join(', ')}`] : []),
    ...(draft.description ? [draft.description] : []),
  ]
}

/**
 * Validate a draft and stage it as a proposal card. Returns what to tell the
 * model (explicitly "not saved", or it claims the work is done) and the card.
 */
export const createProposal = async (
  userId: string,
  threadId: string | null,
  name: string,
  args: Record<string, any>
): Promise<{ toModel: object; proposal: ProposalSummary | null }> => {
  const expiresAt = new Date(Date.now() + PROPOSAL_TTL_MS)

  try {
    if (name === 'propose_workout') {
      const clean = await validateTemplateInput({
        name: String(args.name ?? ''),
        notes: args.notes ?? null,
        source: 'ai',
        exercises: Array.isArray(args.exercises) ? args.exercises : [],
      })

      const scheduledFor = parseDate(args.scheduledFor)
      // A reminder without a date is dropped
      const reminderAt = scheduledFor ? parseDate(args.reminderAt) : null

      const detail = await prisma.exercise.findMany({
        where: { id: { in: clean.exercises.map(e => e.exerciseId) } },
        select: { id: true, name: true },
      })
      const nameById = new Map(detail.map(e => [e.id, e.name]))

      const payload = { template: clean, scheduledFor: scheduledFor?.toISOString() ?? null, reminderAt: reminderAt?.toISOString() ?? null }

      const row = await prisma.aiProposal.create({
        // Cast: plain JSON, but the interfaces lack Prisma's index signature
        data: { userId, threadId, kind: 'create_template', payload: payload as unknown as Prisma.InputJsonObject, expiresAt },
      })

      const lines = workoutCardLines(clean.exercises, nameById)

      return {
        toModel: {
          status: 'drafted_not_saved',
          message:
            'A card has been shown to the athlete. Nothing is saved until they tap it. Tell them it is ready to review — do NOT say it has been added, saved or scheduled.',
          exerciseCount: clean.exercises.length,
        },
        proposal: {
          id: row.id,
          kind: 'create_template',
          title: clean.name,
          lines,
          scheduledFor: payload.scheduledFor,
          reminderAt: payload.reminderAt,
          expiresAt: expiresAt.toISOString(),
        },
      }
    }

    if (name === 'propose_wod') {
      const benchmark = typeof args.benchmark === 'string' ? await benchmarkFor(userId, args.benchmark.trim().toLowerCase()) : null
      if (args.benchmark && !benchmark) {
        return { toModel: { error: `No benchmark "${args.benchmark}". Use one of: ${BENCHMARKS.map(b => b.key).join(', ')}, or write the WOD out.` }, proposal: null }
      }
      const { spec, unmatched } = benchmark
        ? { spec: benchmark.spec, unmatched: [] as string[] }
        : await prepareWod(userId, wodSpecFromArgs(args))

      const card: WodCard = {
        name: String(args.name ?? '').trim().slice(0, 120) || benchmark?.name || 'WOD',
        spec,
        benchmark: benchmark?.key ?? null,
        notes: typeof args.notes === 'string' && args.notes.trim() ? args.notes.trim().slice(0, 300) : null,
        wodId: null,
      }
      const row = await prisma.aiProposal.create({
        data: { userId, threadId, kind: 'create_wod', payload: card as unknown as Prisma.InputJsonObject, expiresAt },
      })

      return {
        toModel: {
          status: 'drafted_not_saved',
          message:
            'A WOD card has been shown to the athlete: from it they can start it live, log a result after doing it, or save it. Nothing is saved yet. Describe the WOD briefly (stimulus, pacing, scaling) — do NOT say it has been saved or added.',
          movements: spec.movements.map(m => m.name),
          ...(unmatched.length ? { keptAsText: unmatched, hint: 'These are on the card as text: they count in the WOD but not in muscle fatigue. Mention it only if it matters.' } : {}),
        },
        proposal: {
          id: row.id,
          kind: 'create_wod',
          title: card.name,
          lines: wodCardLines(card),
          scheduledFor: null,
          reminderAt: null,
          expiresAt: expiresAt.toISOString(),
          wod: card,
        },
      }
    }

    if (name === 'propose_schedule') {
      const templateId = String(args.templateId ?? '')
      const template = await prisma.workoutTemplate.findFirst({
        where: { id: templateId, userId },
        select: { id: true, name: true },
      })
      if (!template) {
        return {
          toModel: { error: 'No saved plan with that id. Call list_templates and use an id from the result.' },
          proposal: null,
        }
      }

      const scheduledFor = parseDate(args.scheduledFor)
      if (!scheduledFor) {
        return { toModel: { error: 'scheduledFor must be an ISO 8601 datetime.' }, proposal: null }
      }
      if (scheduledFor.getTime() > Date.now() + LIMITS.scheduleDays * 86_400_000) {
        return { toModel: { error: 'Workouts can only be scheduled up to a year ahead.' }, proposal: null }
      }
      const reminderAt = parseDate(args.reminderAt)

      const payload = {
        templateId: template.id,
        scheduledFor: scheduledFor.toISOString(),
        reminderAt: reminderAt?.toISOString() ?? null,
      }

      const row = await prisma.aiProposal.create({
        data: { userId, threadId, kind: 'schedule_workout', payload, expiresAt },
      })

      return {
        toModel: {
          status: 'drafted_not_saved',
          message:
            'A card has been shown to the athlete. Nothing is scheduled until they tap it. Do NOT say it has been scheduled.',
        },
        proposal: {
          id: row.id,
          kind: 'schedule_workout',
          title: template.name,
          lines: [`Put "${template.name}" on standby`],
          scheduledFor: payload.scheduledFor,
          reminderAt: payload.reminderAt,
          expiresAt: expiresAt.toISOString(),
        },
      }
    }

    if (name === 'propose_exercise') {
      // Prepared, not created — the card shows exactly what would be saved
      const prepared = await prepareCustomExercise(userId, {
        name: args.name,
        modality: args.modality,
        description: args.description,
        muscles: args.muscles,
        categories: args.categories,
        equipment: args.equipment,
      })

      const payload = {
        name: prepared.name,
        modality: prepared.modalityName,
        description: prepared.description,
        muscles: prepared.muscleLinks.map(link => ({ muscle: link.muscleName, role: link.role })),
        categories: prepared.categoryIds,
        equipment: prepared.equipmentIds,
      }

      const row = await prisma.aiProposal.create({
        data: {
          userId, threadId, kind: 'create_exercise',
          payload: payload as unknown as Prisma.InputJsonObject, expiresAt,
        },
      })

      const lines = exerciseCardLines(payload)

      return {
        toModel: {
          status: 'drafted_not_saved',
          message:
            'A card has been shown to the athlete. The exercise does NOT exist until they tap it, so you cannot use it in a workout yet. Tell them it is ready to review — do NOT say it has been created or added.',
          // Lets the model correct a name that matched the wrong muscle
          resolvedMuscles: prepared.muscleLinks.map(l => `${l.muscleName} (${l.role})`),
        },
        proposal: {
          id: row.id,
          kind: 'create_exercise',
          title: prepared.name,
          lines,
          scheduledFor: null,
          reminderAt: null,
          expiresAt: expiresAt.toISOString(),
        },
      }
    }

    return { toModel: { error: `Unknown tool "${name}".` }, proposal: null }
  } catch (error) {
    // A rejected draft goes back to the model so it can correct itself
    const message =
      error instanceof TemplateValidationError ? error.message :
      // Includes the valid vocabulary, so the retry can succeed
      error instanceof CustomExerciseError ? error.message :
      // An incomplete WOD ("An AMRAP needs a time cap.")
      error instanceof WodError ? error.message :
      'That draft could not be prepared.'
    return { toModel: { error: message }, proposal: null }
  }
}

// ── applying ──────────────────────────────────────────────────────────────

export class ProposalError extends Error {
  constructor(message: string, readonly code: 'not_found' | 'expired' | 'spent' | 'invalid') {
    super(message)
    this.name = 'ProposalError'
  }
}

/**
 * Apply an accepted card — the only AI-path function that writes app data.
 * Reachable only with the athlete's own token; applies exactly the staged payload.
 */
export const applyProposal = async (userId: string, proposalId: string) => {
  const row = await prisma.aiProposal.findFirst({ where: { id: proposalId, userId } })
  if (!row) throw new ProposalError('That suggestion is no longer available.', 'not_found')

  if (row.status !== 'pending') {
    throw new ProposalError(
      row.status === 'applied' ? 'That has already been added.' : 'That suggestion was dismissed.',
      'spent'
    )
  }

  if (row.expiresAt.getTime() < Date.now()) {
    await prisma.aiProposal.update({ where: { id: row.id }, data: { status: 'expired' } })
    throw new ProposalError(
      'That suggestion has expired — ask again and I will draft a fresh one.',
      'expired'
    )
  }

  const payload = row.payload as any

  if (row.kind === 'create_template') {
    // Re-validated: the catalogue may have changed since drafting
    const template = await createTemplate(userId, { ...payload.template, source: 'ai' })

    let scheduled = null
    if (payload.scheduledFor) {
      scheduled = await scheduleTemplate(userId, {
        templateId: template.id,
        scheduledFor: new Date(payload.scheduledFor),
        reminderAt: payload.reminderAt ? new Date(payload.reminderAt) : null,
      })
    }

    await prisma.aiProposal.update({
      where: { id: row.id },
      data: { status: 'applied', appliedAt: new Date() },
    })
    return { kind: row.kind, template, scheduled }
  }

  if (row.kind === 'schedule_workout') {
    const scheduled = await scheduleTemplate(userId, {
      templateId: String(payload.templateId),
      scheduledFor: new Date(payload.scheduledFor),
      reminderAt: payload.reminderAt ? new Date(payload.reminderAt) : null,
    })
    if (!scheduled) throw new ProposalError('That plan no longer exists.', 'invalid')

    await prisma.aiProposal.update({
      where: { id: row.id },
      data: { status: 'applied', appliedAt: new Date() },
    })
    return { kind: row.kind, template: scheduled.template, scheduled }
  }

  if (row.kind === 'create_exercise') {
    // Re-prepared: the duplicate check must reflect the catalogue now
    let prepared
    try {
      prepared = await prepareCustomExercise(userId, payload)
    } catch (error) {
      if (error instanceof CustomExerciseError) {
        throw new ProposalError(error.message, error.code === 'duplicate' ? 'spent' : 'invalid')
      }
      throw error
    }

    const exercise = await createCustomExercise(userId, prepared)

    await prisma.aiProposal.update({
      where: { id: row.id },
      data: { status: 'applied', appliedAt: new Date() },
    })
    return { kind: row.kind, exercise }
  }

  if (row.kind === 'create_wod') {
    // Saved to My WODs (the card can also start or log it without saving: that needs no server step)
    const card = payload as WodCard
    let wod
    try {
      wod = await saveWod(userId, { name: card.name, spec: card.spec, source: 'coach' })
    } catch (error) {
      if (error instanceof WodError) throw new ProposalError(error.message, 'invalid')
      throw error
    }
    await prisma.aiProposal.update({
      where: { id: row.id },
      // Kept on the card, so a reopened chat's card links its results to the saved WOD
      data: { status: 'applied', appliedAt: new Date(), payload: { ...card, wodId: wod.id } as unknown as Prisma.InputJsonObject },
    })
    return { kind: row.kind, wod }
  }

  throw new ProposalError('That suggestion is of an unknown kind.', 'invalid')
}

/** Dismiss a card without applying it. */
export const rejectProposal = async (userId: string, proposalId: string) => {
  const { count } = await prisma.aiProposal.updateMany({
    where: { id: proposalId, userId, status: 'pending' },
    data: { status: 'rejected' },
  })
  return count > 0
}

/**
 * A stored proposal's title and lines, built as createProposal first showed
 * them. Without this a reopened chat drew "3 sets" with no movement names.
 */
const storedCard = (
  kind: string,
  payload: any,
  exerciseNames: Map<string, string>,
  templateNames: Map<string, string>
): { title: string; lines: string[] } => {
  if (kind === 'create_template' && Array.isArray(payload?.template?.exercises)) {
    const exercises = payload.template.exercises.map((e: any) => ({
      exerciseId: String(e.exerciseId),
      sets: Array.isArray(e.sets) ? e.sets : [],
    }))
    return { title: payload.template.name, lines: workoutCardLines(exercises, exerciseNames) }
  }

  if (kind === 'create_wod' && payload?.spec) {
    return { title: payload.name, lines: wodCardLines(payload as WodCard) }
  }

  if (kind === 'create_exercise' && payload?.name) {
    return {
      title: payload.name,
      lines: exerciseCardLines({
        name: payload.name,
        modality: payload.modality,
        description: payload.description ?? null,
        muscles: Array.isArray(payload.muscles) ? payload.muscles : [],
      }),
    }
  }

  // The plan may have been deleted since
  const planName = kind === 'schedule_workout' ? templateNames.get(payload?.templateId) : undefined
  return planName
    ? { title: planName, lines: [`Put "${planName}" on standby`] }
    : { title: 'Scheduled workout', lines: [] }
}

/**
 * Every card a thread produced, for redrawing the conversation. Rejected
 * cards are omitted; `status` is derived so an expired pending card shows as
 * expired.
 */
export const listThreadProposals = async (userId: string, threadId: string) => {
  const rows = await prisma.aiProposal.findMany({
    where: { userId, threadId, status: { in: ['pending', 'applied', 'expired'] } },
    orderBy: { createdAt: 'asc' },
  })

  // Names for every card in two queries: drafted movements, and scheduled plans
  const payloads = rows.map(row => row.payload as any)
  const exerciseIds = payloads.flatMap(p =>
    Array.isArray(p?.template?.exercises) ? p.template.exercises.map((e: any) => String(e.exerciseId)) : []
  )
  const templateIds = rows
    .filter(row => row.kind === 'schedule_workout')
    .map(row => String((row.payload as any)?.templateId ?? ''))

  const [exercises, templates] = await Promise.all([
    exerciseIds.length
      ? prisma.exercise.findMany({ where: { id: { in: exerciseIds } }, select: { id: true, name: true } })
      : [],
    templateIds.length
      ? prisma.workoutTemplate.findMany({ where: { id: { in: templateIds }, userId }, select: { id: true, name: true } })
      : [],
  ])
  const exerciseNames = new Map(exercises.map(e => [e.id, e.name]))
  const templateNames = new Map(templates.map(t => [t.id, t.name]))

  const now = new Date()
  return rows.map((row, i) => {
    const payload = payloads[i]
    const status = row.status === 'pending' && row.expiresAt <= now ? 'expired' : row.status

    return {
      id: row.id,
      kind: row.kind,
      status,
      messageId: row.messageId,
      ...storedCard(row.kind, payload, exerciseNames, templateNames),
      ...(row.kind === 'create_wod' ? { wod: payload as WodCard } : {}),
      scheduledFor: payload?.scheduledFor ?? null,
      reminderAt: payload?.reminderAt ?? null,
      expiresAt: row.expiresAt.toISOString(),
    }
  })
}

/** The declarations in the chat-completions `tools` shape — the only provider adapter. */
export const toolsForChatCompletions = () =>
  TOOL_DECLARATIONS.map(tool => ({
    type: 'function' as const,
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }))
