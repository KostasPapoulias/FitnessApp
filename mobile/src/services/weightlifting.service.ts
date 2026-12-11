import api from './api'
import type { Experience, Feel, LiftBase, Max, MaxPoint, MissReason, Receive } from '../lib/weightlifting'

/** A best: the heaviest made weight for a lift, variant and rep count. */
export interface Best {
  exerciseId: string
  /** `${start}|${receive}`, '' for lifts without options */
  variant: string
  reps: number
  weight: number
  date: string | null
  source: 'logged' | 'record'
}

export interface WeightliftingSummary {
  /** null until the athlete has done the setup */
  experience: Experience | null
  maxes: Partial<Record<LiftBase, Max>>
  /** How each known max got there, oldest first */
  maxHistory?: Partial<Record<LiftBase, MaxPoint[]>>
  bests: Best[]
  records: { exerciseId: string; variant: string; reps: number; weight: number; achievedAt: string | null }[]
  /** Your cue per lift, by exercise id */
  cues: Record<string, string>
  /** Your own list: catalogue lifts you hid, other exercises you added (ids) */
  list?: { hidden: string[]; added: string[] }
}

/** How a lift sits in your list: 'default' puts it back as the catalogue has it */
export type ListState = 'hidden' | 'added' | 'default'

export interface Insights {
  days: number
  comfort: {
    exerciseId: string
    bands: { from: number; to: number; attempts: number; made: number }[]
    /** Heaviest band with ≥ 80% made over ≥ 3 attempts, or null */
    comfortFrom: number | null
  }[]
  misses: {
    missedReps: number
    byReason: Record<string, number>
    byLift: { exerciseId: string; missed: number }[]
    hesitatedAtKnownWeight: number
  }
}

export interface RecordInput {
  exerciseId: string
  start?: string | null
  receive?: string | null
  /** null removes the record */
  weight: number | null
  /** YYYY-MM-DD */
  achievedAt?: string | null
}

export interface LiftHistory {
  bests: Best[]
  sessions: {
    sessionId: string
    date: string
    feel?: Feel | null
    /** The max its percentages were read against when logged */
    maxKg?: number | null
    complex?: { exerciseId: string; reps: number }[] | null
    sets: {
      setNumber: number
      weight: number
      reps: number
      madeReps: number
      start: string | null
      /** How it was actually received */
      receive: string | null
      /** Why the missed rep(s) were missed, if a rep was missed */
      missReason: string | null
      /** New bests this set set at the time; previous null = first record */
      prs: { reps: number; previous: number | null }[]
    }[]
  }[]
}

/** A lift's most recent session */
export interface RecentSession {
  exerciseId: string
  sessionId: string
  date: string
  sets: { setNumber: number; weight: number; reps: number; madeReps: number }[]
}

/** A saved log: the session, the bests it beat, and maxes you set that it went past */
export interface LoggedSession {
  sessionId: string
  prs: { exerciseId: string; reps: number; weight: number; variant: string; previous: number | null }[]
  maxCandidates?: { base: LiftBase; weight: number; previous: number; previousDate: string | null }[]
}

/** One set of a row as marked: reps made, how it was received, why it was missed */
export interface SetMarkPayload {
  made: number
  receive?: Receive | null
  miss?: MissReason | null
  missPart?: number | null
}

/** The body of POST /weightlifting/log */
export interface LogPayload {
  dateTime: string
  rpe?: number | null
  bodyweight?: number | null
  note?: string | null
  lifts: {
    exerciseId?: string
    complex?: { parts: { exerciseId: string; reps: number }[] }
    feel?: Feel | null
    maxKg?: number | null
    note?: string | null
    rows: { weight: number; reps: number; sets: number; marks: SetMarkPayload[] }[]
  }[]
}

/** A weightlifting session, as the home and "copy last time" read it */
export interface OverviewSession {
  sessionId: string
  date: string
  rpe: number | null
  note: string | null
  lifts: {
    exerciseId: string
    feel: Feel | null
    maxKg: number | null
    /** Part of a complex: the same id on each part */
    complex: { id: string; parts: { exerciseId: string; reps: number }[] } | null
    sets: { weight: number; reps: number; madeReps: number; receive: string | null; missReason: string | null }[]
  }[]
}

export interface MaxInput {
  /** A base's dated max… */
  base?: LiftBase
  /** …or a lift's own 1-rep max (presses, hinges) */
  exerciseId?: string
  weight: number
  /** YYYY-MM-DD */
  date?: string | null
  source?: 'tested' | 'logged'
}

/** A PR the server found in a just-logged set (POST /sets answers with these). */
export interface SetPr {
  reps: number
  weight: number
  variant: string
  previous: number | null
}

export const weightliftingService = {
  getSummary: async (): Promise<WeightliftingSummary> => {
    const res = await api.get('/weightlifting/summary')
    return res.data.data
  },

  /** Save the setup; answers with the updated summary. */
  saveProfile: async (experience: Experience, records: RecordInput[]): Promise<WeightliftingSummary> => {
    const res = await api.put('/weightlifting/profile', { experience, records })
    return res.data.data
  },

  /** Save a whole session logged after training */
  logSession: async (payload: LogPayload): Promise<LoggedSession> => {
    const res = await api.post('/weightlifting/log', payload)
    return res.data.data
  },

  /** The last 180 days of weightlifting sessions, newest first */
  getOverview: async (): Promise<OverviewSession[]> => {
    const res = await api.get('/weightlifting/overview')
    return res.data.data
  },

  /** Set a max; answers with the updated summary */
  addMax: async (input: MaxInput): Promise<WeightliftingSummary> => {
    const res = await api.post('/weightlifting/maxes', input)
    return res.data.data
  },

  /** Remove a dated max; answers with the updated summary */
  deleteMax: async (id: string): Promise<WeightliftingSummary> => {
    const res = await api.delete(`/weightlifting/maxes/${id}`)
    return res.data.data
  },

  getInsights: async (): Promise<Insights> => {
    const res = await api.get('/weightlifting/insights')
    return res.data.data
  },

  /** Your reminder for a lift; empty removes it */
  setCue: async (exerciseId: string, cue: string): Promise<void> => {
    await api.put(`/weightlifting/lifts/${exerciseId}/cue`, { cue })
  },

  /** Each lift's most recent session, for "last time" on the plan screen */
  getRecent: async (exerciseIds: string[]): Promise<RecentSession[]> => {
    if (exerciseIds.length === 0) return []
    const res = await api.get('/weightlifting/recent', { params: { ids: exerciseIds.join(',') } })
    return res.data.data
  },

  /** Hide a catalogue lift, add another strength exercise, or reset; answers with the summary */
  setListState: async (exerciseId: string, state: ListState): Promise<WeightliftingSummary> => {
    const res = await api.put(`/weightlifting/list/${exerciseId}`, { state })
    return res.data.data
  },

  getLiftHistory: async (exerciseId: string): Promise<LiftHistory> => {
    const res = await api.get(`/weightlifting/lifts/${exerciseId}/history`)
    return res.data.data
  },
}
