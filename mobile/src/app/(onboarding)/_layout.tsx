import { Stack } from "expo-router";

/** Signed in but not onboarded: only the onboarding wizard is reachable (see the root layout). */
export default function OnboardingLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#111111" } }} />;
}
