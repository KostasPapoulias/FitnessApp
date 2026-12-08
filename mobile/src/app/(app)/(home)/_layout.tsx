import { Stack } from "expo-router";

/**
 * The Home tab is a small stack: Home at the bottom, History (and later
 * Progress) pushed on top with a native back button and swipe-back gesture.
 * Home itself has no header; pushed screens get a dark native one.
 */
export default function HomeStack() {
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: "#111111" },
        headerStyle: { backgroundColor: "#111111" },
        headerTintColor: "#FFFFFF",
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
    </Stack>
  );
}
