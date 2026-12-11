import api from './api'
import { E1rmPoint, ExerciseHistory, HistoryPage, ProgressSummary } from '../types'

/** Ported from frontend/src/services/progress.service.ts; add the other calls as screens need them. */
export const progressService = {
  /** Volume, strength and per-muscle fatigue in one request. */
  getSummary: async (weeks?: number, days?: number): Promise<ProgressSummary> => {
    const res = await api.get('/progress/summary', { params: { weeks, days } })
    return res.data.data
  },

  /** One exercise's estimated 1RM per session, oldest first. */
  getExerciseSeries: async (exerciseId: string): Promise<E1rmPoint[]> => {
    const res = await api.get(`/progress/strength/${exerciseId}`)
    return res.data.data.points
  },

  /**
   * One exercise's recent sessions with every set, newest first (up to 50),
   * plus its all-time best e1RM, session count and last note.
   */
  getExerciseHistory: async (exerciseId: string, limit = 50): Promise<ExerciseHistory> => {
    const res = await api.get(`/progress/exercises/${exerciseId}/history`, { params: { limit } })
    return res.data.data
  },

  /** One page of session history. Pass the previous page's `nextCursor` to continue. */
  getHistory: async (
    options: { cursor?: string; limit?: number; modality?: string } = {}
  ): Promise<HistoryPage> => {
    const res = await api.get('/progress/history', { params: options })
    return res.data.data
  },
}
