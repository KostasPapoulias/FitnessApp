import { Pressable, Text, View } from 'react-native'
import { useT } from '../i18n'
import { ThemePreference, useThemeStore } from '../store/useThemeStore'

const OPTIONS: ThemePreference[] = ['system', 'light', 'dark']

/** System / Light / Dark as a segmented control. Saved on the device; the switch is animated by <ThemeTransition>. */
export function ThemePicker() {
  const { t } = useT()
  // Only the applied choice is highlighted: the highlight then moves as part
  // of the crossfade, instead of jumping ahead of the screenshot
  const preference = useThemeStore((s) => s.preference)
  const setPreference = useThemeStore((s) => s.setPreference)

  return (
    <View className="flex-row rounded-full border border-dark-600 bg-dark-700 p-0.5">
      {OPTIONS.map((option) => {
        const selected = preference === option
        return (
          <Pressable
            key={option}
            onPress={() => setPreference(option)}
            className={`flex-1 items-center rounded-full py-1.5 ${selected ? 'bg-brand-teal' : ''}`}
          >
            <Text className={`text-xs font-semibold ${selected ? 'text-black' : 'text-dark-300'}`}>
              {t(`theme.${option}`)}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}
