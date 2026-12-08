import api from './api'

/** Ported from frontend/src/services/profile.service.ts; add the other calls as screens need them. */
export const profileService = {
  /** Partial update: only the fields sent are changed. */
  updateProfile: async (data: {
    name?: string
    weight?: number
    height?: number
    gender?: string
    fitnessLevel?: string
    goal?: string
    birthDate?: string
    trainingDaysPerWeek?: number
    experienceYears?: number
  }) => {
    const res = await api.put('/profile', data)
    return res.data.data
  },
}
