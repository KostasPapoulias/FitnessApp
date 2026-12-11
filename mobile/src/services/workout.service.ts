import api from './api'
import { PlannedSet, SetPayload } from '../lib/workout'
import { WorkoutSession } from '../types'
import type { SetPr } from './weightlifting.service'

/**
 * Ported from frontend/src/services/workout.service.ts: the calls the strength
 * flow uses. Cardio's run upload, set corrections and notes come later.
 */

export interface PlanSuggestion {
  exerciseId: string
  sets: PlannedSet[]
  /** How the numbers were arrived at; drives the badge on the plan screen. */
  basis: 'progression' | 'repeat' | 'deload' | 'return' | 'estimate' | 'default'
  note: string
  e1rm: number | null
  lastPerformed: string | null
}

/** The unfinished session, if any, for the resume / discard strip. */
export interface ActiveSession {
  id: string
  dateTime: string
  setCount: number
  exerciseNames: string[]
}

/** What POST /finish answers: the server's own summary of the session. */
export interface FinishResult {
  sessionId: string
  totalVolume: number
  avgRpe: number
  /** Seconds */
  duration: number
  systemicLoad: number
  systemicFatigue: number
  musclesAffected: { muscleId: string; muscleName: string; delta: number; newLevel: number }[]
}

export const workoutService = {
  /** Suggested sets from the athlete's history, one request for the whole plan. */
  getPlanSuggestions: async (
    exercises: { exerciseId: string; fallback: PlannedSet[] }[],
  ): Promise<PlanSuggestion[]> => {
    const res = await api.post('/workout/plan-suggestions', { exercises })
    return res.data.data
  },

  startSession: async (): Promise<WorkoutSession> => {
    const res = await api.post('/workout/sessions', {})
    return res.data.data
  },

  /** Attach an exercise to a session; the returned id is what sets are logged against. */
  addExercise: async (
    sessionId: string,
    data: { exerciseId: string; orderIndex: number; notes?: string },
  ): Promise<{ id: string }> => {
    const res = await api.post(`/workout/sessions/${sessionId}/exercises`, data)
    return res.data.data
  },

  /**
   * Log one set. The server upserts on (workoutExerciseId, setNumber), so
   * sending the same set again corrects it rather than duplicating it. That is
   * what makes the offline queue's retries safe.
   */
  logSet: async (sessionId: string, data: SetPayload): Promise<{ prs: SetPr[] }> => {
    const res = await api.post(`/workout/sessions/${sessionId}/sets`, data)
    // PRs only come back for weightlifting sets
    return { prs: res.data.prs ?? [] }
  },

  finishSession: async (sessionId: string, duration: number): Promise<FinishResult> => {
    const res = await api.post(`/workout/sessions/${sessionId}/finish`, { duration })
    return res.data.data
  },

  getActiveSession: async (): Promise<ActiveSession | null> => {
    const res = await api.get('/workout/sessions/active')
    return res.data.data
  },

  /** Delete a session; for a finished one the server also reverses its fatigue. */
  deleteSession: async (sessionId: string) => {
    const res = await api.delete(`/workout/sessions/${sessionId}`)
    return res.data.data as { id: string; reversed: boolean }
  },

  /** Correct a logged set. The server re-scores the session and rebuilds fatigue. Empty fields aren't sent. */
  updateSet: async (setId: string, patch: {
    reps?: number
    weight?: number
    addedWeight?: number
    distance?: number
    time?: number
    rpe?: number | null
  }) => {
    const res = await api.patch(`/workout/sets/${setId}`, patch)
    return res.data.data
  },

  /** Remove one logged set; the session is re-scored and fatigue rebuilt. */
  deleteSet: async (setId: string) => {
    const res = await api.delete(`/workout/sets/${setId}`)
    return res.data.data
  },

  /** An exercise's note in a finished session (notes don't touch fatigue). Empty clears it. */
  updateExerciseNotes: async (sessionId: string, workoutExerciseId: string, notes: string) => {
    const res = await api.patch(`/workout/sessions/${sessionId}/exercises/${workoutExerciseId}`, { notes })
    return res.data.data
  },
}
