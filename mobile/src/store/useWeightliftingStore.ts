import { create } from 'zustand'
import { Experience, LiftBase, Max } from '../lib/weightlifting'
import { exerciseService } from '../services/exercise.service'
import { RecordInput, weightliftingService, WeightliftingSummary } from '../services/weightlifting.service'
import { Exercise } from '../types'

/**
 * The athlete's weightlifting picture: experience, maxes, bests, and the lift
 * catalogue. Not persisted: maxes change with every logged PR, so it's fetched
 * fresh when the picker opens. A workout in progress doesn't need it: each lift
 * keeps a snapshot of its max in useWorkoutStore.
 */
interface WeightliftingStore {
  summary: WeightliftingSummary | null
  lifts: Exercise[]
  loading: boolean
  error: boolean
  /** Summary and lifts, in parallel */
  load: () => Promise<void>
  /** Throws on failure, so the setup screen can show it */
  saveProfile: (experience: Experience, records: RecordInput[]) => Promise<void>
  reset: () => void
}

export const useWeightliftingStore = create<WeightliftingStore>((set) => ({
  summary: null,
  lifts: [],
  loading: false,
  error: false,

  load: async () => {
    set({ loading: true, error: false })
    try {
      const [summary, lifts] = await Promise.all([
        weightliftingService.getSummary(),
        exerciseService.getLifts(),
      ])
      set({ summary, lifts, loading: false })
    } catch {
      set({ loading: false, error: true })
    }
  },

  saveProfile: async (experience, records) => {
    const summary = await weightliftingService.saveProfile(experience, records)
    set({ summary })
  },

  reset: () => set({ summary: null, lifts: [], loading: false, error: false }),
}))

/** The max a lift's percentages refer to, or null. */
export const maxForBase = (summary: WeightliftingSummary | null, base: LiftBase | null | undefined): Max | null =>
  (base && summary?.maxes[base]) || null
