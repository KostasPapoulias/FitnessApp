import { Stack } from "expo-router";

// Login is the group's first screen (where a sign-out lands)
export const unstable_settings = { initialRouteName: "login" };

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#111111" } }} />;
}
