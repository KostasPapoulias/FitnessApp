import api from './api'
import { Exercise, ExerciseCategory } from '../types'

/** Ported from frontend/src/services/exercise.service.ts (the calls the picker needs). */
export const exerciseService = {
  /** Muscle groups, each with its exercise count and current fatigue. */
  getCategories: async (): Promise<ExerciseCategory[]> => {
    const res = await api.get('/exercises/categories')
    return res.data.data
  },

  /**
   * The catalogue, filtered on the server by modality and (for strength) muscle
   * group. Each exercise carries fatigue / equipment flags for this athlete.
   */
  getExercises: async (params: {
    category?: string
    modality?: string
    search?: string
  }): Promise<Exercise[]> => {
    const res = await api.get('/exercises', { params })
    return res.data.data
  },

  /** Every weightlifting lift (squats included), whatever its modality. */
  getLifts: async (): Promise<Exercise[]> => {
    const res = await api.get('/exercises', { params: { lifts: true } })
    return res.data.data
  },
}
