import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/**
 * Workout preferences, kept on this phone (a slice of the web's
 * useSessionPrefsStore). Voice commands and spoken cues come later.
 */
interface SessionPrefsStore {
  /** Buzz when a set is logged, on the last 3 seconds of rest, and when rest ends */
  haptic: boolean
  setHaptic: (on: boolean) => void
}

export const useSessionPrefsStore = create<SessionPrefsStore>()(
  persist(
    (set) => ({
      haptic: true,
      setHaptic: (haptic) => set({ haptic }),
    }),
    { name: 'somatrack_session_prefs', storage: createJSONStorage(() => AsyncStorage) },
  ),
)
