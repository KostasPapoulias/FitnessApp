import { ReactNode } from 'react'
import { Platform, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

/**
 * Full-screen dark page that stays clear of the notch, the home indicator and
 * (with `scroll`) the tab bar.
 *
 * `scroll` — use it for every screen inside the tabs. On iOS the tab bar is
 * translucent and content runs underneath it; iOS pads a scroll view by the
 * bars' height itself when `contentInsetAdjustmentBehavior="automatic"`. A
 * plain View gets no such help. On Android, native tabs already pad the bottom,
 * so only the status bar (top) needs handling.
 *
 * Insets come from a hook rather than <SafeAreaView className> because
 * NativeWind only styles components it knows about (React Native's own).
 */
export function Screen({
  children,
  className = '',
  scroll = false,
}: {
  children: ReactNode
  className?: string
  scroll?: boolean
}) {
  const insets = useSafeAreaInsets()

  if (scroll) {
    return (
      <ScrollView
        className="flex-1 bg-dark-900"
        contentInsetAdjustmentBehavior="automatic"
        // flex-grow: short content still fills the screen, so flex-1 spacers work
        contentContainerClassName={`flex-grow px-6 pb-6 ${className}`}
        contentContainerStyle={{ paddingTop: Platform.OS === 'android' ? insets.top + 16 : 16 }}
      >
        {children}
      </ScrollView>
    )
  }

  return (
    <View
      className={`flex-1 bg-dark-900 px-6 ${className}`}
      style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}
    >
      {children}
    </View>
  )
}
