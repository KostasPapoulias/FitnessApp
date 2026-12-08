import { Stack } from "expo-router";
import { useThemeColors } from "../../../theme/useThemeColors";

/**
 * The Home tab is a small stack: Home at the bottom, History (and later
 * Progress) pushed on top with a native back button and swipe-back gesture.
 * Home itself has no header; pushed screens get a native one in the theme's colours.
 */
export default function HomeStack() {
  const colors = useThemeColors();
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.neutral[900] },
        headerStyle: { backgroundColor: colors.neutral[900] },
        headerTintColor: colors.neutral[100],
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
    </Stack>
  );
}
