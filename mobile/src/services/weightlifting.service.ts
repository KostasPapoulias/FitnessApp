import api from './api'
import type { Experience, LiftBase, Max } from '../lib/weightlifting'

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
  bests: Best[]
  records: { exerciseId: string; variant: string; reps: number; weight: number; achievedAt: string | null }[]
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

  getLiftHistory: async (exerciseId: string): Promise<LiftHistory> => {
    const res = await api.get(`/weightlifting/lifts/${exerciseId}/history`)
    return res.data.data
  },
}
