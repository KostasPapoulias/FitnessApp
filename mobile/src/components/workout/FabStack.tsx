import { Pressable, Text, View } from 'react-native'
import { useTabBarClearance } from './ContinueTray'

export interface Fab {
  key: string
  /** A short glyph or emoji */
  glyph: string
  label: string
  onPress: () => void
  onLongPress?: () => void
  /** The main action: bigger and filled */
  primary?: boolean
  disabled?: boolean
}

/**
 * Floating action buttons stacked on the right edge, above the tab bar: the
 * screen's actions without taking a row of the screen. The primary action
 * sits at the bottom, nearest the thumb.
 */
export function FabStack({ fabs }: { fabs: Fab[] }) {
  const bottom = useTabBarClearance()
  return (
    <View className="absolute right-4 items-center gap-3" style={{ bottom }} pointerEvents="box-none">
      {fabs.map((f) => (
        <Pressable
          key={f.key}
          onPress={f.onPress}
          onLongPress={f.onLongPress}
          disabled={f.disabled}
          accessibilityRole="button"
          accessibilityLabel={f.label}
          className={`items-center justify-center rounded-full active:opacity-80 ${
            f.primary ? 'h-16 w-16 bg-brand-teal' : 'h-12 w-12 border border-dark-600 bg-dark-800'
          } ${f.disabled ? 'opacity-40' : ''}`}
          style={{ boxShadow: '0 6px 16px rgba(0,0,0,0.3)' }}
        >
          <Text className={`${f.primary ? 'text-2xl font-extrabold text-black' : 'text-lg text-dark-100'}`}>{f.glyph}</Text>
        </Pressable>
      ))}
    </View>
  )
}
