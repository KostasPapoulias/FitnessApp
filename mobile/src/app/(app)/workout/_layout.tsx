import { Stack } from 'expo-router'
import { useT } from '../../../i18n'
import { useThemeColors } from '../../../theme/useThemeColors'

/**
 * The Workout tab is a stack, one screen per step of the web flow:
 *
 *   index     Start: pick the training type, resume an unfinished workout
 *   browse    muscle groups (strength)
 *   exercises the exercise list, filtered by group / search
 *
 * Weightlifting is logged after training, not run live:
 *   lifts        weightlifting home: maxes, log, this week, your lifts, recent sessions, tools
 *   wl-log       the session log (draft until saved), then what was saved
 *   wl-set       one row's sets: made / missed, why, how caught (native sheet)
 *   wl-pick      add a lift to the log, or a part to a complex (modal)
 *   wl-complex   build a complex: 2–4 lifts as one set (modal)
 *   wl-list      your lift list: hide catalogue lifts, add strength exercises (modal)
 *   wl-add       search strength exercises to add to that list (modal on top)
 *   wl-maxes     your maxes (dated, with history) and ratios
 *   wl-brief     before you lift: bests and last logs (modal)
 *   wl-warmup-ref  a warm-up to glance at (modal)
 *   wl-setup     experience and records
 *   lift-history one lift over time: chart, week by week, 4 weeks vs 4, max steps, PRs, bests, sessions
 *   wl-chart     that lift's chart, big (full-screen modal)
 *   wl-insights  technique vs strength, comfort zone, misses
 *   wl-meet      a mock meet: 3 + 3 attempts on the competition clock
 *
 * WODs (one score, not sets; live or logged after):
 *   wod          the WOD home: new, yours, benchmarks, recent results
 *   wod-build    build one / look it over: format, timing, movements; Start live or Log result
 *   wod-pick     add a movement: the whole catalogue, or a text line (modal)
 *   wod-scan     a photo of the board being read; one WOD → the builder, several → pick one
 *   wod-live     the clock (countdown, then the format's clock), kept awake
 *   wod-result   the score, feel, Rx / scaled; saved as a finished session
 *
 * Strength (live):
 *   plan      Plan Sets: reps, weight, RPE and rest per exercise
 *   active    the live workout (the rest timer is a state of this screen)
 *   finish    saves the session and shows the summary
 *
 * Data doesn't travel through the URL: every screen reads useWorkoutStore,
 * so the stack only decides what's on screen. The live screens hide the header
 * and turn off swipe-back, so a stray swipe can't leave a running workout.
 *
 * Charts you drag across: from iOS 26 a sideways swipe anywhere on a screen
 * goes back (react-native-screens turns `fullScreenGestureEnabled` on by
 * default there). On lift-history that stole the chart scrub, so it's off
 * there and the back swipe works from the edge only; wl-chart is a modal that
 * closes with Done, so a scrub can never dismiss it.
 */
/**
 * The Start screen is always at the bottom of the stack, also when another
 * tab opens a screen here directly (the coach's WOD card opens wod-live), so
 * Back and "Done" always have somewhere to go.
 */
export const unstable_settings = { initialRouteName: 'index' }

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
      <Stack.Screen name="lifts" options={{ title: t('home.title'), headerLargeTitle: true }} />
      <Stack.Screen name="wl-log" options={{ title: t('log.title') }} />
      <Stack.Screen
        name="wl-set"
        options={{
          title: '',
          headerShown: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.6, 0.95],
          sheetGrabberVisible: true,
          contentStyle: { backgroundColor: colors.neutral[800] },
        }}
      />
      <Stack.Screen name="wl-pick" options={{ title: t('log.addLift'), presentation: 'modal' }} />
      <Stack.Screen name="wl-complex" options={{ title: t('cx.title'), presentation: 'modal' }} />
      {/* Modals, so they also open over the picker (itself a modal) */}
      <Stack.Screen name="wl-list" options={{ title: t('list.title'), presentation: 'modal' }} />
      <Stack.Screen name="wl-add" options={{ title: t('list.addTitle'), presentation: 'modal' }} />
      <Stack.Screen name="wl-maxes" options={{ title: t('home.maxes'), headerLargeTitle: true }} />
      <Stack.Screen name="wl-brief" options={{ title: t('brief.title'), presentation: 'modal' }} />
      <Stack.Screen name="wl-warmup-ref" options={{ title: t('log.warmup'), presentation: 'modal' }} />
      <Stack.Screen name="wl-setup" options={{ title: t('wl.setupHeader') }} />
      <Stack.Screen name="lift-history" options={{ title: '', fullScreenGestureEnabled: false }} />
      <Stack.Screen name="wl-chart" options={{ title: '', presentation: 'fullScreenModal', gestureEnabled: false }} />
      <Stack.Screen name="wl-insights" options={{ title: t('ins.title') }} />
      <Stack.Screen name="wl-meet" options={{ title: t('meet.title'), gestureEnabled: false }} />
      <Stack.Screen name="wod" options={{ title: t('wod.title'), headerLargeTitle: true }} />
      <Stack.Screen name="wod-build" options={{ title: t('wod.new') }} />
      <Stack.Screen name="wod-pick" options={{ title: t('wod.addMovement'), presentation: 'modal' }} />
      <Stack.Screen name="wod-scan" options={{ title: t('wod.scanTitle') }} />
      <Stack.Screen name="wod-live" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="wod-result" options={{ title: t('wod.yourScore'), gestureEnabled: false }} />
      <Stack.Screen name="plan" options={{ title: t('plan.title') }} />
      <Stack.Screen name="active" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="finish" options={{ headerShown: false, gestureEnabled: false }} />
    </Stack>
  )
}
