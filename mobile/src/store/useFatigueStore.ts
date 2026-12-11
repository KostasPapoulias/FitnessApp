import { create } from 'zustand'
import { fatigueService } from '../services/fatigue.service'
import { MuscleFatigue, SleepReadiness, TrainingLoad } from '../types'

/**
 * Muscle fatigue and readiness for Home's body map.
 *
 * Not persisted: fatigue decays by the hour, so a saved copy would be wrong by
 * the next launch. It is always fetched fresh.
 *
 * Differences from the web store:
 * - The selected muscle is kept by NAME and looked up in `muscles`, not stored
 *   as a copy. After an override the list is refetched, and the open popup
 *   shows the new level (the web's copy stayed stale).
 * - `loaded` / `error` let Home tell "not fetched yet" from "fetched, 0%".
 * - `reset()` runs on logout, so the next account never sees this one's data.
 */
interface FatigueStore {
  muscles: MuscleFatigue[]
  readinessScore: number
  /** Sleep's share of readinessScore; null until the first fetch */
  sleep: SleepReadiness | null
  /** Whole-body fatigue, 0–100 (cardio and metcons load it) */
  systemicFatigue: number
  /** The weeks-long trend; null until fetched (Profile) */
  trainingLoad: TrainingLoad | null
  /** True once a fetch has succeeded */
  loaded: boolean
  isLoading: boolean
  error: boolean
  selectedMuscleName: string | null

  fetchFatigue: () => Promise<void>
  /** A failure leaves the last value: the card just doesn't update */
  fetchTrainingLoad: () => Promise<void>
  selectMuscle: (muscleName: string | null) => void
  /** Throws on failure, so the popup can show it */
  overrideMuscle: (muscleId: string, level: number) => Promise<void>
  reset: () => void
}

const INITIAL = {
  muscles: [],
  readinessScore: 0,
  sleep: null,
  systemicFatigue: 0,
  trainingLoad: null,
  loaded: false,
  isLoading: false,
  error: false,
  selectedMuscleName: null,
}

export const useFatigueStore = create<FatigueStore>((set) => ({
  ...INITIAL,

  fetchFatigue: async () => {
    set({ isLoading: true, error: false })
    try {
      const data = await fatigueService.getCurrent()
      set({
        muscles: data.muscles,
        readinessScore: data.readinessScore,
        sleep: data.sleep ?? null,
        systemicFatigue: data.systemicFatigue ?? 0,
        loaded: true,
        isLoading: false,
      })
    } catch {
      // Keeps whatever was shown before; Home decides how to show the error
      set({ isLoading: false, error: true })
    }
  },

  fetchTrainingLoad: async () => {
    try {
      set({ trainingLoad: await fatigueService.getTrainingLoad() })
    } catch {
      // Keeps the last value
    }
  },

  selectMuscle: (muscleName) => set({ selectedMuscleName: muscleName }),

  overrideMuscle: async (muscleId, level) => {
    await fatigueService.override(muscleId, level)
    // Overriding one muscle changes readiness too, so refetch everything
    await useFatigueStore.getState().fetchFatigue()
  },

  reset: () => set(INITIAL),
}))

/** The muscle whose popup is open, or null. */
export const useSelectedMuscle = () =>
  useFatigueStore((s) => s.muscles.find((m) => m.muscleName === s.selectedMuscleName) ?? null)
