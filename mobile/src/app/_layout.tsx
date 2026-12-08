// Tailwind styles for the whole app. Imported once, here in the root layout only.
import "../../global.css";

import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { BootScreen } from "../components/BootScreen";
import { useAuthStore } from "../store/useAuthStore";
import { useLocaleStore } from "../store/useLocaleStore";
import { useThemeStore } from "../store/useThemeStore";
import { ThemeTransition } from "../theme/ThemeTransition";
import { useThemeColors } from "../theme/useThemeColors";

// Keep the native splash up until <BootScreen> has drawn its identical first frame
SplashScreen.preventAutoHideAsync();

/** A persisted zustand store's `persist` API (the part we need). */
type Persisted = {
  persist: {
    hasHydrated: () => boolean;
    onFinishHydration: (fn: () => void) => () => void;
  };
};

/** True once a persisted store has been read back from AsyncStorage (async on native). */
function useHydrated(store: Persisted) {
  const [hydrated, setHydrated] = useState(store.persist.hasHydrated());
  useEffect(
    () => store.persist.onFinishHydration(() => setHydrated(true)),
    [store],
  );
  return hydrated;
}

/**
 * The app's one navigation decision, three gates:
 *   signed out                        → (auth)        login, register
 *   signed in, onboarding not done    → (onboarding)  the setup wizard
 *   signed in, onboarded              → (app)         the tabs
 * `Stack.Protected` makes the other groups unreachable, and when the state
 * changes (login, finishing onboarding, logout, a 401) expo-router moves to
 * the group that is now allowed. Screens never navigate between them.
 */
export default function RootLayout() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
  // `user` can be briefly null right after sign-in; only a loaded profile
  // without onboardingCompletedAt counts as "not onboarded" (same as the web)
  const needsOnboarding = useAuthStore(
    (s) =>
      s.isAuthenticated &&
      s.user != null &&
      !s.user.profile?.onboardingCompletedAt,
  );
  const localeHydrated = useHydrated(useLocaleStore);
  // Wait for the saved theme too, so the app never flashes the wrong one
  const themeHydrated = useHydrated(useThemeStore);
  const colors = useThemeColors();

  // Once per launch: read the saved token and confirm it with the server
  useEffect(() => {
    void useAuthStore.getState().bootstrap();
  }, []);

  const ready = !isBootstrapping && localeHydrated && themeHydrated;
  // The animated boot screen stays until it has faded out
  const [bootVisible, setBootVisible] = useState(true);
  const hideBoot = useCallback(() => setBootVisible(false), []);

  return (
    // Tracks the keyboard frame by frame, for the keyboard-aware components
    <KeyboardProvider>
      {/* Light text over the always-dark boot screen, then "auto" follows the theme */}
      <StatusBar style={bootVisible ? "light" : "auto"} />
      {/* The app only mounts once we know which group to show; the boot screen covers the wait */}
      {ready && (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.neutral[900] },
          }}
        >
          <Stack.Protected guard={!isAuthenticated}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={needsOnboarding}>
            <Stack.Screen name="(onboarding)" />
          </Stack.Protected>
          <Stack.Protected guard={isAuthenticated && !needsOnboarding}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
        </Stack>
      )}
      {bootVisible && <BootScreen done={ready} onHidden={hideBoot} />}
      {/* Last, so it covers everything during a light/dark switch */}
      <ThemeTransition />
    </KeyboardProvider>
  );
}
