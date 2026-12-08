import { Stack } from "expo-router";
import { useThemeColors } from "../../theme/useThemeColors";

// Login is the group's first screen (where a sign-out lands)
export const unstable_settings = { initialRouteName: "login" };

export default function AuthLayout() {
  const colors = useThemeColors();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.neutral[900] } }} />;
}
