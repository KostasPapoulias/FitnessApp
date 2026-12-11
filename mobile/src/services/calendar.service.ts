import api from './api'

/**
 * Ported from frontend/src/services/calendar.service.ts, with the response
 * shapes typed (the web left them `any`). Dates are YYYY-MM-DD on the
 * phone's calendar.
 */

/** One trained day in the month grid */
export interface DaySummary {
  sessionId: string
  totalVolume: number
  avgRpe: number
  duration: number
  intensity: 'rest' | 'low' | 'medium' | 'high'
  color: string
  exerciseCount: number
}

export interface DaySet {
  id: string
  setNumber: number
  rpe: number | null
  strength: { reps: number; weight: number } | null
  cardio: { distance: number | null; time: number | null } | null
  calisthenics: { reps: number; addedWeight: number; time: number | null } | null
  /** A recorded run's summary (the route itself is fetched on its own) */
  run: { distanceM: number; durationSec: number; avgPaceSec: number; elevationGainM: number; source: string } | null
}

export interface DayExercise {
  workoutExerciseId: string
  name: string
  notes: string | null
  categories: string[]
  muscles: string[]
  sets: DaySet[]
}

export interface DaySession {
  id: string
  dateTime: string
  duration: number | null
  totalVolume: number | null
  avgRpe: number | null
  notes: string | null
  exercises: DayExercise[]
}

export interface DayDetail {
  session: {
    dateTime: string
    duration: number
    totalVolume: number
    avgRpe: number
    sessionCount: number
    exerciseCount: number
  }
  sessions: DaySession[]
  /** Each worked muscle's fatigue after the day's last session */
  fatigueSnapshot: { muscleName: string; fatigueLevelAfter: number; delta: number; color: string }[]
}

export interface ActivityData {
  weeks: { monthLabel: string; days: { date: string; level: number; future: boolean }[] }[]
  streak: { current: number; longest: number; totalThisYear: number; consistencyPct: number }
}

export interface MusclesData {
  weekHeads: string[]
  muscleRows: { name: string; cells: number[]; status: 'neglected' | 'overloaded' | 'balanced' }[]
  /** Already in the app's language (Accept-Language) */
  muscleInsight: string
  coachTip: string
}

export const calendarService = {
  /** month is 1–12 */
  getMonth: async (month: number, year: number): Promise<Record<string, DaySummary>> => {
    const res = await api.get('/calendar', { params: { month, year } })
    return res.data.data?.days ?? {}
  },

  /** null when nothing was finished that day */
  getDay: async (date: string): Promise<DayDetail | null> => {
    const res = await api.get(`/calendar/${date}`)
    return res.data.data
  },

  getActivity: async (): Promise<ActivityData> => {
    const res = await api.get('/calendar/activity')
    return res.data.data
  },

  getMuscles: async (): Promise<MusclesData> => {
    const res = await api.get('/calendar/muscles')
    return res.data.data
  },
}
