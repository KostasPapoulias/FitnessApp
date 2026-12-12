import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { isLocale } from '../i18n/locales'
import { clearToken, loadToken, setToken } from '../lib/tokenStorage'
import api, { setUnauthorizedHandler } from '../services/api'
import { settingsService } from '../services/settings.service'
import { User } from '../types'
import { useLocaleStore } from './useLocaleStore'
import { useFatigueStore } from './useFatigueStore'
import { resetWorkoutOnLogout } from './useWorkoutStore'
import { useWeightliftingStore } from './useWeightliftingStore'
// Read inside logout only, so the two stores importing each other is fine
import { useProfileStore } from './useProfileStore'
import { useCalendarStore } from './useCalendarStore'
import { useWodStore } from './useWodStore'

/**
 * Who is signed in. Ported from frontend/src/store/useAuthStore.ts.
 *
 * The big difference from the web: the token lives in SecureStore, which is
 * async, so a cold launch can't know synchronously whether the user is signed
 * in. `bootstrap()` (called once by the root layout) reads it and checks it
 * with the server; until then `isBootstrapping` is true and the app shows a splash.
 */
interface AuthStore {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  /** True until bootstrap() has decided whether the stored token is still valid. */
  isBootstrapping: boolean

  bootstrap: () => Promise<void>
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string, name: string) => Promise<void>
  logout: () => Promise<void>
  fetchMe: () => Promise<void>
}

/**
 * Squares the device's language with the account's: the account wins, unless
 * the language was picked on a signed-out screen, in which case it is saved to
 * the account. A failed save stays pending and retries next launch.
 */
const reconcileLocale = (accountLanguage: unknown) => {
  const { locale, pendingSync, setLocale, markSynced } = useLocaleStore.getState()

  if (pendingSync) {
    if (accountLanguage === locale) {
      markSynced()
      return
    }
    settingsService
      .updateSettings({ language: locale })
      .then(() => {
        if (useLocaleStore.getState().locale === locale) markSynced()
      })
      .catch(() => {})
    return
  }

  if (isLocale(accountLanguage) && accountLanguage !== locale) setLocale(accountLanguage)
}

/** Resolves once the saved user has been read back from AsyncStorage */
const authHydrated = () =>
  new Promise<void>((resolve) => {
    if (useAuthStore.persist.hasHydrated()) return resolve()
    const unsubscribe = useAuthStore.persist.onFinishHydration(() => {
      unsubscribe()
      resolve()
    })
  })

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      isBootstrapping: true,

      bootstrap: async () => {
        // Read the token (SecureStore) and the saved user (AsyncStorage) at the same time
        const [token] = await Promise.all([loadToken(), authHydrated()])
          if (!token) {
            set({ isAuthenticated: false, isBootstrapping: false })
            return
          }
          if (get().user) {
            // Saved user: open the app now; the server confirms the token in the background
            set({ isAuthenticated: true, isBootstrapping: false })
            void get().fetchMe()
            return
          }
          // No saved user yet (first launch after this update): wait for the server, as before
          set({ isAuthenticated: true })
          await get().fetchMe()
        },

      // isLoading is cleared in `finally`, so a rejected attempt can be retried
      login: async (email, password) => {
        set({ isLoading: true })
        try {
          const res = await api.post('/auth/login', { email, password })
          const { token, user } = res.data.data
          await setToken(token)
          set({ user, isAuthenticated: true })
          reconcileLocale(user?.settings?.language)
        } finally {
          set({ isLoading: false })
        }
      },

      register: async (email, password, name) => {
        set({ isLoading: true })
        try {
          // The account starts in the language Register was showing
          const language = useLocaleStore.getState().locale
          const res = await api.post('/auth/register', { email, password, name, language })
          const { token, user } = res.data.data
          await setToken(token)
          set({ user, isAuthenticated: true })
          reconcileLocale(user?.settings?.language)
        } finally {
          set({ isLoading: false })
        }
      },

      logout: async () => {
        await clearToken()
        // This account's data, so the next one never sees it: fatigue, and the
        // persisted in-progress workout with its queued sets
        useFatigueStore.getState().reset()
        useWeightliftingStore.getState().reset()
        useProfileStore.getState().reset()
        useCalendarStore.getState().reset()
        useWodStore.getState().reset()
        await resetWorkoutOnLogout()
        set({ user: null, isAuthenticated: false, isBootstrapping: false })
      },

      fetchMe: async () => {
        try {
          const res = await api.get('/auth/me')
          set({ user: res.data.data, isAuthenticated: true })
          reconcileLocale(res.data.data?.settings?.language)
        } catch (error: any) {
          // Only a rejected token signs out. No signal (gym basement, Render
          // waking up) keeps the saved session instead of kicking the user out.
          if (error?.response?.status === 401) await get().logout()
        } finally {
          set({ isBootstrapping: false })
        }
      },
    }),
    {
      name: 'somatrack_auth',
      storage: createJSONStorage(() => AsyncStorage),
      // Persist the profile only; the token lives in SecureStore
      partialize: (state) => ({ user: state.user }),
    }
  )
)

// Any 401 outside the credential endpoints (see api.ts) means the session is over
setUnauthorizedHandler(() => {
  void useAuthStore.getState().logout()
})
