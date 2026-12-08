import AsyncStorage from '@react-native-async-storage/async-storage'
import { colorScheme } from 'nativewind'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

export type ThemePreference = 'system' | 'light' | 'dark'

interface ThemeStore {
  /** 'system' follows the phone's own light/dark setting */
  preference: ThemePreference
  setPreference: (preference: ThemePreference) => void
}

/**
 * Applies a preference to the whole app. NativeWind's colorScheme.set() calls
 * React Native's Appearance.setColorScheme, which overrides light/dark for
 * THIS app only: className colours (CSS variables), useColorScheme(), the
 * native tab bar, the keyboard, alerts and the status bar all follow.
 * 'system' hands control back to the phone's setting.
 *
 * (Not NativeWind's useColorScheme().setColorScheme: that one refuses unless
 * Tailwind's darkMode is 'class'. This lower-level call has no such check.)
 */
const apply = (preference: ThemePreference) => colorScheme.set(preference)

/**
 * The light/dark choice. Kept on the device, not the account: it's a
 * per-phone preference, and the server's setting only knows light/dark,
 * not "follow the system".
 */
export const useThemeStore = create<ThemeStore>()(
  persist(
    (set) => ({
      preference: 'system',
      setPreference: (preference) => {
        apply(preference)
        set({ preference })
      },
    }),
    {
      name: 'somatrack_theme',
      storage: createJSONStorage(() => AsyncStorage),
      // On launch: apply the saved choice once it has been read back
      onRehydrateStorage: () => (state) => apply(state?.preference ?? 'system'),
    }
  )
)
