import { create } from 'zustand'
import { onboardingService, OnboardingState } from '../services/onboarding.service'
import { BiometricPoint, ProfileData, ProfilePatch, profileService } from '../services/profile.service'
import { SettingsPatch, settingsService } from '../services/settings.service'
import { useAuthStore } from './useAuthStore'
import { useLocaleStore } from './useLocaleStore'

/**
 * The Profile tab's data, shared by its screens: the main page reads it, and
 * the sheets (edit, log sleep, log nutrition, training setup) change it and
 * return. Because they all read this one store, a save shows on the page the
 * moment the sheet closes, with no refetch-on-focus juggling.
 *
 * Not persisted: it's fetched when Profile opens. Cleared on logout.
 */
interface ProfileStore {
  data: ProfileData | null
  /** Bodyweight over time, oldest first */
  weight: BiometricPoint[]
  /** Equipment and injuries (Training setup); null until loaded */
  setup: OnboardingState | null
  status: 'idle' | 'loading' | 'error' | 'ready'
  /** A settings change that didn't save (and was put back) */
  settingsError: boolean

  /** Profile, bodyweight and setup, in parallel */
  load: () => Promise<void>
  /** Throws on failure (the edit sheet shows it) */
  saveProfile: (patch: ProfilePatch) => Promise<void>
  /** Optimistic: shown at once, put back if the save fails */
  saveSettings: (patch: SettingsPatch) => Promise<void>
  /** After Training setup saves */
  reloadSetup: () => Promise<void>
  reset: () => void
}

const INITIAL = {
  data: null,
  weight: [],
  setup: null,
  status: 'idle' as const,
  settingsError: false,
}

const loadWeight = () => profileService.getBiometrics('WEIGHT').then((s) => s.points)

export const useProfileStore = create<ProfileStore>((set, get) => ({
  ...INITIAL,

  load: async () => {
    // A reload keeps the page on screen; only the first load shows a spinner
    if (!get().data) set({ status: 'loading' })
    try {
      const [data, weight, setup] = await Promise.all([
        profileService.getProfile(),
        // Independent cards: one failing doesn't blank the page
        loadWeight().catch(() => get().weight),
        onboardingService.getState().catch(() => get().setup),
      ])
      set({ data, weight, setup, status: 'ready' })
    } catch {
      set({ status: get().data ? 'ready' : 'error' })
    }
  },

  saveProfile: async (patch) => {
    const saved = await profileService.updateProfile(patch)
    set((s) => ({ data: s.data ? { ...s.data, profile: saved } : s.data }))
    // Other tabs read the user from the auth store (Home's name and body map)
    await useAuthStore.getState().fetchMe()
    // A changed weight adds a point
    loadWeight().then((weight) => set({ weight })).catch(() => {})
  },

  saveSettings: async (patch) => {
    const before = get().data
    if (!before?.settings) return
    const previousLocale = useLocaleStore.getState().locale
    set({ data: { ...before, settings: { ...before.settings, ...patch } }, settingsError: false })
    // The language switches at once; put back with the rest on failure
    if (patch.language) useLocaleStore.getState().setLocale(patch.language)
    try {
      const settings = await settingsService.updateSettings(patch)
      set((s) => ({ data: s.data ? { ...s.data, settings } : s.data }))
      // Other screens read settings (units) from the signed-in user
      if (patch.preferredUnit) void useAuthStore.getState().fetchMe()
    } catch {
      set({ data: before, settingsError: true })
      if (patch.language) useLocaleStore.getState().setLocale(previousLocale)
    }
  },

  reloadSetup: async () => {
    try {
      set({ setup: await onboardingService.getState() })
    } catch {
      // The row's summary just stays as it was
    }
  },

  reset: () => set(INITIAL),
}))
