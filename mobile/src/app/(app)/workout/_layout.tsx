import { Stack } from 'expo-router'
import { useT } from '../../../i18n'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * The Workout tab is a stack, one screen per step of the web flow:
 *
 *   index     Start: pick the training type, resume an unfinished workout
 *   browse    muscle groups (strength)
 *   exercises the exercise list, filtered by group / search
 *   lifts     weightlifting: pick lifts instead of muscle groups
 *   wl-setup  weightlifting experience and records
 *   lift-history  one lift's bests and sessions
 *   plan      Plan Sets: reps, weight, RPE and rest per exercise
 *   active    the live workout (the rest timer is a state of this screen)
 *   finish    saves the session and shows the summary
 *
 * Data doesn't travel through the URL: every screen reads useWorkoutStore,
 * so the stack only decides what's on screen. The live screens hide the header
 * and turn off swipe-back, so a stray swipe can't leave a running workout.
 */
export default function WorkoutStack() {
  const { t } = useT()
  const colors = useThemeColors()
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.neutral[900] },
        headerStyle: { backgroundColor: colors.neutral[900] },
        headerTintColor: colors.neutral[100],
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="browse" options={{ title: t('modality.strength') }} />
      <Stack.Screen name="exercises" options={{ title: t('exlist.title') }} />
      <Stack.Screen name="lifts" options={{ title: t('modality.weightlifting') }} />
      <Stack.Screen name="wl-setup" options={{ title: t('wl.setupHeader') }} />
      <Stack.Screen name="lift-history" options={{ title: '' }} />
      <Stack.Screen name="plan" options={{ title: t('plan.title') }} />
      <Stack.Screen name="active" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="finish" options={{ headerShown: false, gestureEnabled: false }} />
    </Stack>
  )
}
