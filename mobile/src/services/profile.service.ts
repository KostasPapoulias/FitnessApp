import api from './api'
import { Settings, UserProfile } from '../types'

/** What GET /profile answers: the profile, settings, totals and the latest logs. */
export interface ProfileData {
  id: string
  email: string
  profile: UserProfile | null
  settings: Settings | null
  stats: { totalWorkouts: number; totalVolume: number; avgRpe: number }
  /** The most recent sleep / nutrition / HRV logged (not necessarily today's) */
  today: {
    sleepDuration: number | null
    sleepScore: number | null
    protein: number | null
    calories: number | null
    hrv: number | null
  }
}

export interface ProfilePatch {
  name?: string
  weight?: number
  height?: number
  gender?: string
  fitnessLevel?: string
  trainingFocus?: string
  birthDate?: string
  trainingDaysPerWeek?: number
  experienceYears?: number
}

export interface BiometricPoint {
  measuredAt: string
  value: number
  source: string
}

export interface BiometricSeries {
  type: string
  days: number
  points: BiometricPoint[]
}

/** Ported from frontend/src/services/profile.service.ts. */
export const profileService = {
  getProfile: async (): Promise<ProfileData> => {
    const res = await api.get('/profile')
    return res.data.data
  },

  /** Partial update: only the fields sent are changed. Answers with the saved profile. */
  updateProfile: async (data: ProfilePatch): Promise<UserProfile> => {
    const res = await api.put('/profile', data)
    return res.data.data
  },

  /** A measurement series, oldest first (only WEIGHT is written today). */
  getBiometrics: async (
    type: 'WEIGHT' | 'BODY_FAT' | 'LEAN_MASS' | 'HEART_RATE' | 'HRV' | 'SLEEP_SCORE' = 'WEIGHT',
    days?: number,
  ): Promise<BiometricSeries> => {
    const res = await api.get('/profile/biometrics', { params: { type, days } })
    return res.data.data
  },

  /** Deletes the account and everything in it. */
  deleteAccount: async (): Promise<void> => {
    await api.delete('/profile/account')
  },
}
