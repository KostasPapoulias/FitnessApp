import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import {
  addEntry, ComplexPart, editRow, localDay, LogLift, LogRow, madeMark, markSet, SetMark, toLogPayload,
} from '../lib/liftLog'
import type { Feel, LiftBase } from '../lib/weightlifting'
import { LoggedSession, weightliftingService } from '../services/weightlifting.service'
import { Exercise } from '../types'

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/**
 * The weightlifting log being written: a draft kept on the phone (it survives
 * the app closing), filled during or after training, sent to the server in
 * one go with save(). Nothing reaches the server before that.
 *
 * Screens never build rows themselves: they call these actions, and the
 * rules (merging "75×1" into "75×1×3", keeping marks in step) live in
 * lib/liftLog.ts, where they're tested.
 */
interface LiftLogStore {
  /** The session's day, YYYY-MM-DD; today by default */
  day: string
  lifts: LogLift[]
  /** Session RPE the athlete set; null = suggested from how the lifts felt */
  rpe: number | null
  bodyweight: number | null
  note: string
  /** The complex being built (Build complex screen) */
  complex: ComplexPart[]
  /** Show the warm-up floating button (the athlete can hide it) */
  warmupFab: boolean

  setDay: (day: string) => void
  /** Add a lift (or keep the one already there); answers with its card key */
  addLift: (exercise: Exercise) => string
  removeLift: (key: string) => void
  moveLift: (key: string, by: -1 | 1) => void
  /** Add typed sets to a card (same weight × reps as the last row: more sets of it) */
  addRows: (key: string, weight: number, reps: number, sets: number) => void
  /** Another set of the last row */
  sameAgain: (key: string) => void
  /** Replace the card's rows (copy last time) */
  copyRows: (key: string, rows: { weight: number; reps: number; sets: number }[]) => void
  updateRow: (key: string, rowId: string, patch: Partial<Pick<LogRow, 'weight' | 'reps' | 'sets'>>) => void
  removeRow: (key: string, rowId: string) => void
  markSet: (key: string, rowId: string, index: number, patch: Partial<SetMark>) => void
  setFeel: (key: string, feel: Feel | null) => void
  setBase: (key: string, base: LiftBase | null) => void
  setNote: (key: string, note: string, open?: boolean) => void
  setSession: (patch: Partial<Pick<LiftLogStore, 'rpe' | 'bodyweight' | 'note'>>) => void

  /** Build complex */
  complexAdd: (exercise: Exercise) => void
  complexSetReps: (index: number, reps: number) => void
  complexRemove: (index: number) => void
  complexMove: (index: number, by: -1 | 1) => void
  /** Put the built complex in the log; answers with its card key */
  complexCommit: () => string | null
  complexReset: () => void

  setWarmupFab: (on: boolean) => void
  /**
   * Send the log; on success the draft is cleared. Throws on failure (the
   * draft stays). `maxOf` is each card's max (needs the summary, which lives
   * in another store); `rpe` is the one to send.
   */
  save: (maxOf: (l: LogLift) => number | null, rpe: number | null) => Promise<LoggedSession>
  clear: () => void
}

const today = () => localDay(new Date())
const empty = () => ({ lifts: [] as LogLift[], rpe: null, bodyweight: null, note: '', day: today() })

const newCard = (over: Partial<LogLift>): LogLift => ({
  key: newId(), exercise: null, parts: null, feel: null, base: null, note: '', noteOpen: false, rows: [], ...over,
})

export const useLiftLogStore = create<LiftLogStore>()(
  persist(
    (set, get) => {
      const mapLift = (key: string, fn: (l: LogLift) => LogLift) =>
        set((s) => ({ lifts: s.lifts.map((l) => (l.key === key ? fn(l) : l)) }))
      const mapRow = (key: string, rowId: string, fn: (r: LogRow) => LogRow) =>
        mapLift(key, (l) => ({ ...l, rows: l.rows.map((r) => (r.id === rowId ? fn(r) : r)) }))

      return {
        ...empty(),
        complex: [],
        warmupFab: true,

        setDay: (day) => set({ day }),

        addLift: (exercise) => {
          const had = get().lifts.find((l) => l.exercise?.id === exercise.id)
          if (had) return had.key
          const card = newCard({ exercise })
          set((s) => ({ lifts: [...s.lifts, card] }))
          return card.key
        },

        removeLift: (key) => set((s) => ({ lifts: s.lifts.filter((l) => l.key !== key) })),

        moveLift: (key, by) =>
          set((s) => {
            const i = s.lifts.findIndex((l) => l.key === key)
            const j = i + by
            if (i < 0 || j < 0 || j >= s.lifts.length) return s
            const lifts = [...s.lifts]
            ;[lifts[i], lifts[j]] = [lifts[j], lifts[i]]
            return { lifts }
          }),

        addRows: (key, weight, reps, sets) => mapLift(key, (l) => ({ ...l, rows: addEntry(l.rows, weight, reps, sets, newId()) })),

        sameAgain: (key) =>
          mapLift(key, (l) => {
            const last = l.rows[l.rows.length - 1]
            return last ? { ...l, rows: addEntry(l.rows, last.weight, last.reps, 1, newId()) } : l
          }),

        copyRows: (key, rows) =>
          mapLift(key, (l) => ({
            ...l,
            rows: rows.map((r) => ({ id: newId(), ...r, marks: Array.from({ length: r.sets }, () => madeMark(r.reps)) })),
          })),

        updateRow: (key, rowId, patch) => mapRow(key, rowId, (r) => editRow(r, patch)),

        removeRow: (key, rowId) => mapLift(key, (l) => ({ ...l, rows: l.rows.filter((r) => r.id !== rowId) })),

        markSet: (key, rowId, index, patch) => mapRow(key, rowId, (r) => markSet(r, index, patch)),

        setFeel: (key, feel) => mapLift(key, (l) => ({ ...l, feel })),
        setBase: (key, base) => mapLift(key, (l) => ({ ...l, base })),
        setNote: (key, note, open) => mapLift(key, (l) => ({ ...l, note, noteOpen: open ?? l.noteOpen })),
        setSession: (patch) => set(patch),

        complexAdd: (exercise) => set((s) => (s.complex.length >= 4 ? s : { complex: [...s.complex, { exercise, reps: 1 }] })),
        complexSetReps: (index, reps) =>
          set((s) => ({ complex: s.complex.map((p, i) => (i === index ? { ...p, reps: Math.max(1, Math.min(5, reps)) } : p)) })),
        complexRemove: (index) => set((s) => ({ complex: s.complex.filter((_, i) => i !== index) })),
        complexMove: (index, by) =>
          set((s) => {
            const j = index + by
            if (j < 0 || j >= s.complex.length) return s
            const complex = [...s.complex]
            ;[complex[index], complex[j]] = [complex[j], complex[index]]
            return { complex }
          }),
        complexCommit: () => {
          const parts = get().complex
          if (parts.length < 2) return null
          const card = newCard({ parts })
          set((s) => ({ lifts: [...s.lifts, card], complex: [] }))
          return card.key
        },
        complexReset: () => set({ complex: [] }),

        setWarmupFab: (warmupFab) => set({ warmupFab }),

        save: async (maxOf, rpe) => {
          const { day, lifts, bodyweight, note } = get()
          const result = await weightliftingService.logSession(
            toLogPayload(day, lifts, new Date(), { rpe, bodyweight, note }, maxOf),
          )
          set(empty())
          return result
        },

        clear: () => set(empty()),
      }
    },
    {
      name: 'somatrack_lift_log',
      version: 2,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        day: s.day, lifts: s.lifts, rpe: s.rpe, bodyweight: s.bodyweight, note: s.note, complex: s.complex, warmupFab: s.warmupFab,
      }),
      // Version 1 drafts: rows had one "made" total and one receive; spread
      // them into per-set marks the way the server used to (misses at the end)
      migrate: (persisted, version) => {
        const saved = (persisted ?? {}) as { lifts?: unknown[] } & Record<string, unknown>
        if (version < 2 && Array.isArray(saved.lifts)) {
          saved.lifts = (saved.lifts as { key: string; exercise: Exercise; rows: { id: string; weight: number; reps: number; sets: number; made: number; receive: string | null }[] }[])
            .map((l) => newCard({
              key: l.key,
              exercise: l.exercise,
              rows: l.rows.map((r) => {
                let left = r.made
                return {
                  id: r.id, weight: r.weight, reps: r.reps, sets: r.sets,
                  marks: Array.from({ length: r.sets }, () => {
                    const made = Math.min(r.reps, Math.max(0, left))
                    left -= made
                    return { made, receive: (r.receive as SetMark['receive']) ?? null, miss: null, missPart: null }
                  }),
                }
              }),
            }))
        }
        return saved as unknown as LiftLogStore
      },
      // A draft from an earlier day keeps that day; an empty one starts on today
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<LiftLogStore>
        const lifts = saved.lifts ?? []
        return { ...current, ...saved, lifts, day: lifts.length > 0 && saved.day ? saved.day : today() }
      },
    },
  ),
)
