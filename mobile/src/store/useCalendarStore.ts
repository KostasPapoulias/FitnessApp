import { create } from 'zustand'
import { ActivityData, calendarService, DayDetail, DaySummary, MusclesData } from '../services/calendar.service'
import { workoutService } from '../services/workout.service'
import { useFatigueStore } from './useFatigueStore'

/**
 * The Calendar tab's data, shared by its screens: the month grid and day
 * (index), one exercise's sets (exercise sheet) and the set editor (set
 * sheet). The sheets are routes of their own, so they can't take callbacks
 * from the page: they call the actions here instead, and every screen reading
 * the store redraws from the same copy.
 *
 * Edits (a set changed or removed, a session deleted) re-read the day and
 * the month, and refetch fatigue, since the server rebuilds it.
 */
interface CalendarStore {
  /** The month on screen; month is 1–12 */
  month: number
  year: number
  days: Record<string, DaySummary>
  monthLoading: boolean
  /** YYYY-MM-DD, or null */
  selectedDate: string | null
  day: DayDetail | null
  dayLoading: boolean
  activity: ActivityData | null
  muscles: MusclesData | null
  error: boolean

  showMonth: (month: number, year: number) => Promise<void>
  /** Re-read what's on screen (the tab came back into view: a workout may have been logged) */
  refresh: () => Promise<void>
  /** Select a day (null clears it); jumps to its month if needed */
  selectDate: (date: string | null) => Promise<void>
  loadActivity: () => Promise<void>
  loadMuscles: () => Promise<void>
  /** Each throws on failure, so the screen can show the server's reason */
  updateSet: (setId: string, patch: Parameters<typeof workoutService.updateSet>[1]) => Promise<void>
  deleteSet: (setId: string) => Promise<void>
  deleteSession: (sessionId: string) => Promise<void>
  /** Patched in place: notes change nothing else */
  saveNotes: (sessionId: string, workoutExerciseId: string, notes: string) => Promise<void>
  reset: () => void
}

/** A function, so a reset (next account) opens on the month it is then */
const initial = () => ({
  month: new Date().getMonth() + 1,
  year: new Date().getFullYear(),
  days: {},
  monthLoading: false,
  selectedDate: null,
  day: null,
  dayLoading: false,
  activity: null,
  muscles: null,
  error: false,
})

export const useCalendarStore = create<CalendarStore>((set, get) => {
  /** After an edit: the day and month changed, and so did fatigue (and the streak, for a deleted session) */
  const reloadAfterEdit = async () => {
    const { selectedDate, month, year } = get()
    const [day, days] = await Promise.all([
      selectedDate ? calendarService.getDay(selectedDate) : Promise.resolve(null),
      calendarService.getMonth(month, year),
    ])
    set({ day, days })
    void useFatigueStore.getState().fetchFatigue()
    calendarService.getActivity().then((activity) => set({ activity })).catch(() => {})
  }

  return {
    ...initial(),

    showMonth: async (month, year) => {
      set({ month, year, monthLoading: true, error: false })
      try {
        const days = await calendarService.getMonth(month, year)
        // A quick ‹ › ‹ only keeps the answer for the month still on screen
        if (get().month === month && get().year === year) set({ days, monthLoading: false })
      } catch {
        set({ monthLoading: false, error: true })
      }
    },

    refresh: async () => {
      const { month, year, selectedDate } = get()
      await Promise.all([
        get().showMonth(month, year),
        get().loadActivity(),
        selectedDate
          ? calendarService.getDay(selectedDate).then((day) => get().selectedDate === selectedDate && set({ day })).catch(() => {})
          : Promise.resolve(),
      ])
    },

    selectDate: async (date) => {
      if (date === null) {
        set({ selectedDate: null, day: null })
        return
      }
      const [y, m] = date.split('-').map(Number)
      if (y !== get().year || m !== get().month) void get().showMonth(m, y)
      set({ selectedDate: date, day: null, dayLoading: true })
      try {
        const day = await calendarService.getDay(date)
        if (get().selectedDate === date) set({ day, dayLoading: false })
      } catch {
        if (get().selectedDate === date) set({ dayLoading: false, error: true })
      }
    },

    loadActivity: async () => {
      try {
        set({ activity: await calendarService.getActivity() })
      } catch {
        // The header streak shows "…" and the tab its empty state
      }
    },

    loadMuscles: async () => {
      try {
        set({ muscles: await calendarService.getMuscles() })
      } catch {
        set({ error: true })
      }
    },

    updateSet: async (setId, patch) => {
      await workoutService.updateSet(setId, patch)
      await reloadAfterEdit()
    },

    deleteSet: async (setId) => {
      await workoutService.deleteSet(setId)
      await reloadAfterEdit()
    },

    deleteSession: async (sessionId) => {
      await workoutService.deleteSession(sessionId)
      await reloadAfterEdit()
    },

    saveNotes: async (sessionId, workoutExerciseId, notes) => {
      await workoutService.updateExerciseNotes(sessionId, workoutExerciseId, notes)
      // The server stores a cleared note as null
      const stored = notes.trim() || null
      set((s) => ({
        day: s.day && {
          ...s.day,
          sessions: s.day.sessions.map((session) =>
            session.id !== sessionId ? session : {
              ...session,
              exercises: session.exercises.map((e) => (e.workoutExerciseId === workoutExerciseId ? { ...e, notes: stored } : e)),
            }),
        },
      }))
    },

    reset: () => set(initial()),
  }
})
