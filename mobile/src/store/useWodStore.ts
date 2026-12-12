import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { DEFAULTS, WodLibrary, WodMovement, WodSpec } from '../lib/wod'
import { wodService } from '../services/wod.service'

/**
 * The WOD on the go, from the builder to the result:
 *
 *   draft  what's being built or about to be done (a new one, a saved one, a benchmark)
 *   live   a run in progress: when GO is (after the countdown), each round tapped,
 *          and when it ended. Times, not ticks, so the clock is right after
 *          the app was in the background or killed (lib/wod.ts clockAt).
 *
 * Both are kept on the phone (AsyncStorage): a WOD running when the phone
 * locks, or the app gets closed, is still there when it opens.
 *
 * The library (your WODs, the benchmarks, recent results) comes from the
 * server each time the hub opens, so it isn't saved.
 */

export interface WodDraft {
  name: string
  spec: WodSpec
  /** Set when it's a saved WOD or a benchmark: results compare with the earlier ones */
  wodId?: string | null
  benchmark?: string | null
  /** Changed since it was opened (a saved one can be updated) */
  edited?: boolean
  /** Where a new one came from, kept when it's saved ('coach' = drafted in the AI chat) */
  source?: 'manual' | 'photo' | 'coach'
}

export interface LiveRun {
  /** GO, epoch ms (the countdown runs until then) */
  startAt: number
  /** When each full round was tapped, epoch ms */
  roundTaps: number[]
  /** Set when it ended (finished, capped or stopped) */
  endedAt: number | null
}

const COUNTDOWN_MS = 10_000

interface WodStore {
  draft: WodDraft | null
  live: LiveRun | null
  library: WodLibrary | null
  libraryError: boolean

  loadLibrary: () => Promise<void>
  /** A blank WOD, or a copy of a saved one / benchmark */
  open: (draft: WodDraft) => void
  setName: (name: string) => void
  setSpec: (patch: Partial<WodSpec>) => void
  /** A whole new spec (a format switch drops the old format's fields) */
  replaceSpec: (spec: WodSpec) => void
  addMovement: (m: WodMovement) => void
  updateMovement: (index: number, patch: Partial<WodMovement>) => void
  removeMovement: (index: number) => void
  moveMovement: (index: number, by: -1 | 1) => void

  /** Starts the 10 s countdown; GO is at the end of it */
  start: () => void
  tapRound: () => void
  undoRound: () => void
  end: (at?: number) => void
  /** Back to the builder (the run is dropped) */
  cancelRun: () => void
  /** After the result is saved */
  done: () => void
  reset: () => void
}

export const blankDraft = (): WodDraft => ({
  name: '',
  spec: { format: 'amrap', ...DEFAULTS.amrap, movements: [] },
})

export const useWodStore = create<WodStore>()(
  persist(
    (set, get) => {
      /** Every builder change goes through here, so `edited` is always right */
      const editDraft = (fn: (d: WodDraft) => Partial<WodDraft>) => {
        const d = get().draft
        if (d) set({ draft: { ...d, ...fn(d), edited: true } })
      }
      const editMovements = (fn: (ms: WodMovement[]) => WodMovement[]) =>
        editDraft((d) => ({ spec: { ...d.spec, movements: fn(d.spec.movements) } }))

      return {
        draft: null,
        live: null,
        library: null,
        libraryError: false,

        loadLibrary: async () => {
          try {
            set({ library: await wodService.getLibrary(), libraryError: false })
          } catch {
            set({ libraryError: true })
          }
        },

        open: (draft) => set({ draft: { ...draft, edited: false }, live: null }),
        setName: (name) => editDraft(() => ({ name })),
        setSpec: (patch) => editDraft((d) => ({ spec: { ...d.spec, ...patch } })),
        replaceSpec: (spec) => editDraft(() => ({ spec })),
        addMovement: (m) => editMovements((ms) => [...ms, m]),
        updateMovement: (index, patch) => editMovements((ms) => ms.map((m, i) => (i === index ? { ...m, ...patch } : m))),
        removeMovement: (index) => editMovements((ms) => ms.filter((_, i) => i !== index)),
        moveMovement: (index, by) =>
          editMovements((ms) => {
            const to = index + by
            if (to < 0 || to >= ms.length) return ms
            const next = [...ms]
            ;[next[index], next[to]] = [next[to], next[index]]
            return next
          }),

        start: () => set({ live: { startAt: Date.now() + COUNTDOWN_MS, roundTaps: [], endedAt: null } }),
        tapRound: () => {
          const live = get().live
          if (live && !live.endedAt) set({ live: { ...live, roundTaps: [...live.roundTaps, Date.now()] } })
        },
        undoRound: () => {
          const live = get().live
          if (live && !live.endedAt) set({ live: { ...live, roundTaps: live.roundTaps.slice(0, -1) } })
        },
        end: (at = Date.now()) => {
          const live = get().live
          if (live && !live.endedAt) set({ live: { ...live, endedAt: Math.max(at, live.startAt) } })
        },
        cancelRun: () => set({ live: null }),
        done: () => set({ draft: null, live: null }),
        reset: () => set({ draft: null, live: null, library: null, libraryError: false }),
      }
    },
    {
      name: 'somatrack_wod',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ draft: s.draft, live: s.live }),
    },
  ),
)
