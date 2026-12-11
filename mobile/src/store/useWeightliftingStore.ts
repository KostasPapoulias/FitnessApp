import { create } from 'zustand'
import { Experience, LiftBase, Max } from '../lib/weightlifting'
import { exerciseService } from '../services/exercise.service'
import {
  LiftHistory, MaxInput, OverviewSession, RecentSession, RecordInput, weightliftingService, WeightliftingSummary,
} from '../services/weightlifting.service'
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
  /** Each lift's last session, by exercise id, for the plan screen */
  recent: Record<string, RecentSession>
  /** The last 180 days of sessions (home, "copy last time"); null until loaded */
  overview: OverviewSession[] | null
  /**
   * Each lift's history, by exercise id, as last fetched. The lift screen
   * loads it and the big chart (wl-chart) reads the same copy, so opening the
   * chart doesn't wait on the network again.
   */
  histories: Record<string, LiftHistory>
  /** Fetch one lift's history into `histories`; throws on failure */
  loadHistory: (exerciseId: string) => Promise<void>
  loading: boolean
  error: boolean
  /** Summary and lifts, in parallel */
  load: () => Promise<void>
  /** Throws on failure, so the setup screen can show it */
  saveProfile: (experience: Experience, records: RecordInput[]) => Promise<void>
  /** Fetch "last time" for these lifts; a failure just leaves it out */
  loadRecent: (exerciseIds: string[]) => Promise<void>
  /** Summary, lifts and the sessions overview, in parallel */
  loadAll: () => Promise<void>
  /** Set a max (throws on failure); the summary is replaced by the server's */
  addMax: (input: MaxInput) => Promise<void>
  deleteMax: (id: string) => Promise<void>
  reset: () => void
}

export const useWeightliftingStore = create<WeightliftingStore>((set) => ({
  summary: null,
  lifts: [],
  recent: {},
  overview: null,
  histories: {},
  loading: false,
  error: false,

  loadHistory: async (exerciseId) => {
    const history = await weightliftingService.getLiftHistory(exerciseId)
    set((s) => ({ histories: { ...s.histories, [exerciseId]: history } }))
  },

  loadAll: async () => {
    const overview = weightliftingService.getOverview().then((o) => set({ overview: o })).catch(() => {})
    await Promise.all([useWeightliftingStore.getState().load(), overview])
  },

  addMax: async (input) => {
    const summary = await weightliftingService.addMax(input)
    set({ summary })
  },

  deleteMax: async (id) => {
    const summary = await weightliftingService.deleteMax(id)
    set({ summary })
  },

  loadRecent: async (exerciseIds) => {
    try {
      const sessions = await weightliftingService.getRecent(exerciseIds)
      set((s) => ({ recent: { ...s.recent, ...Object.fromEntries(sessions.map((r) => [r.exerciseId, r])) } }))
    } catch {
      // "Last time" is a hint; the plan works without it
    }
  },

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

  reset: () => set({ summary: null, lifts: [], recent: {}, overview: null, histories: {}, loading: false, error: false }),
}))

/** The max a lift's percentages refer to, or null. */
export const maxForBase = (summary: WeightliftingSummary | null, base: LiftBase | null | undefined): Max | null =>
  (base && summary?.maxes[base]) || null
