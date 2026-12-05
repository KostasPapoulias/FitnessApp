import { ReactNode } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

/**
 * Full-screen dark page that stays clear of the notch and home indicator.
 * Insets come from a hook rather than <SafeAreaView className> because
 * NativeWind only styles components it knows about (React Native's own).
 */
export function Screen({ children, className = '' }: { children: ReactNode; className?: string }) {
  const insets = useSafeAreaInsets()
  return (
    <View
      className={`flex-1 bg-dark-900 px-6 ${className}`}
      style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}
    >
      {children}
    </View>
  )
}
