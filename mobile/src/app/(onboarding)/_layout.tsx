import { Stack } from "expo-router";
import { useThemeColors } from "../../theme/useThemeColors";

/** Signed in but not onboarded: only the onboarding wizard is reachable (see the root layout). */
export default function OnboardingLayout() {
  const colors = useThemeColors();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.neutral[900] } }} />;
}
