import api from './api'
import { FatigueData, TrainingLoad } from '../types'

/** Ported from frontend/src/services/fatigue.service.ts. */
export const fatigueService = {
  getCurrent: async (): Promise<FatigueData> => {
    const res = await api.get('/fatigue/current')
    return res.data.data
  },

  /** The weeks-long trend: fitness, fatigue, form (Profile's training load card). */
  getTrainingLoad: async (): Promise<TrainingLoad> => {
    const res = await api.get('/fatigue/load')
    return res.data.data
  },

  /** Sets one muscle's fatigue by hand (0–100). */
  override: async (muscleId: string, fatigueLevel: number) => {
    const res = await api.put(`/fatigue/${muscleId}`, { fatigueLevel })
    return res.data.data
  },
}
