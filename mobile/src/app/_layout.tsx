// Tailwind styles for the whole app. Imported once, here in the root layout only.
import "../../global.css";

import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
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
 * The app's one navigation decision: signed out → the (auth) screens,
 * signed in → the (app) tabs. `Stack.Protected` makes the other group
 * unreachable, and when `isAuthenticated` flips (login, logout, a 401)
 * expo-router moves to the group that is now allowed. Screens never
 * navigate to login themselves.
 */
export default function RootLayout() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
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
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#111111" } }}>
        <Stack.Protected guard={!isAuthenticated}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={isAuthenticated}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
