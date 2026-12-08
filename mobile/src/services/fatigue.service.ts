import api from './api'
import { FatigueData } from '../types'

/** Ported from frontend/src/services/fatigue.service.ts (getTrainingLoad comes with Progress). */
export const fatigueService = {
  getCurrent: async (): Promise<FatigueData> => {
    const res = await api.get('/fatigue/current')
    return res.data.data
  },

  /** Sets one muscle's fatigue by hand (0–100). */
  override: async (muscleId: string, fatigueLevel: number) => {
    const res = await api.put(`/fatigue/${muscleId}`, { fatigueLevel })
    return res.data.data
  },
}
