import { router } from 'expo-router'
import { Platform, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useT } from '../../i18n'
import { liftName } from '../../lib/weightlifting'
import { useWorkoutStore } from '../../store/useWorkoutStore'

/** Approximate height of the iOS tab bar above the home indicator. */
const IOS_TAB_BAR = 56

/**
 * How far from the bottom a floating element must sit to clear the tab bar.
 * On iOS the native tab bar is translucent and screens run underneath it; on
 * Android the native tabs already end the screen above the bar.
 */
export function useTabBarClearance() {
  const insets = useSafeAreaInsets()
  return Platform.OS === 'ios' ? insets.bottom + IOS_TAB_BAR : 12
}

/** Space to leave under a list so its last row can scroll above the tray. */
export const TRAY_SPACE = 96

/**
 * The floating "N exercises selected · Plan Sets →" bar of the picker screens.
 * Hidden when nothing is selected.
 */
export function ContinueTray() {
  const { t, tn } = useT()
  const selected = useWorkoutStore((s) => s.selectedExercises)
  const bottom = useTabBarClearance()
  if (selected.length === 0) return null

  return (
    <View
      className="absolute left-4 right-4 flex-row items-center gap-3 rounded-card border border-brand-teal/50 bg-dark-800 p-3"
      style={{ bottom, boxShadow: '0 8px 24px rgba(0,0,0,0.35)' }}
    >
      <View className="min-w-0 flex-1">
        <Text className="text-sm font-semibold text-dark-100">{tn('tray.selected', selected.length)}</Text>
        <Text numberOfLines={1} className="mt-0.5 text-xs text-dark-400">
          {selected.map((se) => liftName(se.exercise)).join(', ')}
        </Text>
      </View>
      <Pressable
        onPress={() => router.push('/workout/plan')}
        className="rounded-btn bg-brand-teal px-4 py-2.5 active:opacity-80"
      >
        {/* Weightlifting builds a workout (presets, %); strength plans sets */}
        <Text className="text-sm font-bold text-black">
          {t(selected.some((se) => se.lift) ? 'tray.buildWorkout' : 'tray.planSets')}
        </Text>
      </Pressable>
    </View>
  )
}
