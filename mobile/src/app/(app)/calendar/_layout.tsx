import { Stack } from 'expo-router'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * The Calendar tab is a stack:
 *
 *   index     Month (grid + the day's workouts), Activity (a year's heatmap,
 *             streaks) and Muscles (sets per muscle, 8 weeks)
 *   exercise  one exercise of a day: its sets and note (sheet from the bottom)
 *   set       correct or remove one set (a second sheet, over the first)
 *
 * The sheets take ids in the URL and read the day from useCalendarStore, so
 * after an edit every open screen shows the new numbers.
 */
export default function CalendarStack() {
  const colors = useThemeColors()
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
      <Stack.Screen
        name="exercise"
        options={{
          headerShown: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.6, 0.95],
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: colors.neutral[800] },
        }}
      />
      <Stack.Screen
        name="set"
        options={{
          headerShown: false,
          presentation: 'formSheet',
          sheetAllowedDetents: 'fitToContents',
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: colors.neutral[800] },
        }}
      />
    </Stack>
  )
}
