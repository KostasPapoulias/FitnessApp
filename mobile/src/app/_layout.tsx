// Tailwind styles for the whole app. Imported once, here in the root layout only.
import "../../global.css";

import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { useAuthStore } from "../store/useAuthStore";
import { useLocaleStore } from "../store/useLocaleStore";

// Keep the native splash up until we know which screen to show
SplashScreen.preventAutoHideAsync();

/** True once the locale store has been read back from AsyncStorage (async on native). */
function useLocaleHydrated() {
  const [hydrated, setHydrated] = useState(useLocaleStore.persist.hasHydrated());
  useEffect(() => useLocaleStore.persist.onFinishHydration(() => setHydrated(true)), []);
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
    (s) => s.isAuthenticated && s.user != null && !s.user.profile?.onboardingCompletedAt
  );
  const localeHydrated = useLocaleHydrated();

  // Once per launch: read the saved token and confirm it with the server
  useEffect(() => {
    void useAuthStore.getState().bootstrap();
  }, []);

  const ready = !isBootstrapping && localeHydrated;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // Native splash is still covering the screen
  if (!ready) return null;

  return (
    // Tracks the keyboard frame by frame, for the keyboard-aware components
    <KeyboardProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#111111" } }}>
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
    </KeyboardProvider>
  );
}
